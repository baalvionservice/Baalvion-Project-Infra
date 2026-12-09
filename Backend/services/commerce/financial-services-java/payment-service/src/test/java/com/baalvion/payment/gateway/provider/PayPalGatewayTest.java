package com.baalvion.payment.gateway.provider;

import com.baalvion.payment.gateway.exception.WebhookVerificationException;
import com.baalvion.payment.gateway.spi.GatewayChargeRequest;
import com.baalvion.payment.gateway.spi.GatewayChargeResponse;
import com.baalvion.payment.gateway.spi.GatewayStatus;
import com.baalvion.payment.gateway.spi.PaymentMethod;
import com.baalvion.payment.gateway.spi.ProviderConfig;
import com.baalvion.payment.gateway.spi.RefundRequest;
import com.baalvion.payment.gateway.spi.RefundResult;
import com.baalvion.payment.gateway.spi.WebhookResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.BiFunction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** PayPal talked to through a stand-in server on this machine: no account, no money. */
class PayPalGatewayTest {

  private record Seen(String method, String path, String body, String requestId) {}

  private HttpServer server;
  private final List<Seen> seen = new ArrayList<>();
  /** Answers by "METHOD path". Each returns {status, body}. */
  private final Map<String, BiFunction<String, Seen, String[]>> routes = new java.util.concurrent.ConcurrentHashMap<>();
  private PayPalGateway gateway;
  private ProviderConfig live;

  @BeforeEach
  void start() throws IOException {
    server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/", exchange -> {
      String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
      Seen call = new Seen(exchange.getRequestMethod(), exchange.getRequestURI().getPath(), body, exchange.getRequestHeaders().getFirst("PayPal-Request-Id"));
      if (!call.path().equals("/v1/oauth2/token")) {
        seen.add(call);
      }
      String[] answer = routes.getOrDefault(call.method() + " " + call.path(), (b, s) -> new String[] {"404", "{}"}).apply(body, call);
      byte[] bytes = answer[1].getBytes(StandardCharsets.UTF_8);
      exchange.getResponseHeaders().add("Content-Type", "application/json");
      exchange.sendResponseHeaders(Integer.parseInt(answer[0]), bytes.length);
      exchange.getResponseBody().write(bytes);
      exchange.close();
    });
    server.start();
    routes.put("POST /v1/oauth2/token", (b, s) -> new String[] {"200", "{\"access_token\":\"tok\",\"expires_in\":3000}"});
    gateway = new PayPalGateway(new ObjectMapper());
    live = new ProviderConfig("paypal", false, Map.of("clientId", "id", "clientSecret", "secret", "webhookId", "WH-1"),
      Map.of("baseUrl", "http://127.0.0.1:" + server.getAddress().getPort()));
  }

  @AfterEach
  void stop() {
    server.stop(0);
  }

  private static GatewayChargeRequest request(String amount, String currency, Map<String, String> metadata) {
    return new GatewayChargeRequest("paypal", new BigDecimal(amount), currency, PaymentMethod.CARD, "rankdesk_1", "idem-1", Map.of(), metadata);
  }

  private static final Map<String, String> URLS = Map.of("returnUrl", "https://seo.example/billing?paid=check");

  private static String captured(String id, String status, String value, String currency) {
    return "{\"id\":\"ORDER1\",\"status\":\"COMPLETED\",\"purchase_units\":[{\"payments\":{\"captures\":[{\"id\":\"" + id + "\",\"status\":\"" + status
      + "\",\"amount\":{\"currency_code\":\"" + currency + "\",\"value\":\"" + value + "\"}}]}}]}";
  }

  @Test
  void initiateSendsTheAmountInMajorUnitsAndReturnsTheApprovalLink() {
    routes.put("POST /v2/checkout/orders", (b, s) -> new String[] {"201", "{\"id\":\"ORDER1\",\"status\":\"PAYER_ACTION_REQUIRED\",\"links\":[{\"rel\":\"payer-action\",\"href\":\"https://paypal.test/approve\"}]}"});

    GatewayChargeResponse response = gateway.initiate(request("4900", "USD", URLS), live);

    assertThat(response.providerRef()).isEqualTo("ORDER1");
    assertThat(response.status()).isEqualTo(GatewayStatus.CREATED);
    assertThat(response.clientParams()).containsEntry("approveUrl", "https://paypal.test/approve");
    Seen sent = seen.get(0);
    assertThat(sent.requestId()).isEqualTo("idem-1");
    assertThat(sent.body()).contains("\"value\":\"49.00\"", "\"currency_code\":\"USD\"", "\"intent\":\"CAPTURE\"", "https://seo.example/billing?paid=check");
  }

  @Test
  void currenciesWithoutDecimalsAreNotDivided_andUnsupportedOnesAreRefusedWithoutACall() {
    routes.put("POST /v2/checkout/orders", (b, s) -> new String[] {"201", "{\"id\":\"O\",\"links\":[{\"rel\":\"approve\",\"href\":\"https://paypal.test/a\"}]}"});
    gateway.initiate(request("5000", "JPY", URLS), live);
    assertThat(seen.get(0).body()).contains("\"value\":\"5000\"");

    seen.clear();
    assertThatThrownBy(() -> gateway.initiate(request("4900", "INR", URLS), live)).isInstanceOf(IllegalArgumentException.class).hasMessageContaining("INR");
    assertThatThrownBy(() -> gateway.initiate(request("4900", "USD", Map.of()), live)).hasMessageContaining("returnUrl");
    assertThatThrownBy(() -> gateway.initiate(request("4900", "USD", Map.of("returnUrl", "javascript:alert(1)")), live)).hasMessageContaining("returnUrl");
    assertThat(seen).isEmpty();
  }

  @Test
  void testModeMakesNoCall() {
    ProviderConfig mock = new ProviderConfig("paypal", true, Map.of(), Map.of());
    GatewayChargeResponse response = gateway.initiate(request("4900", "USD", URLS), mock);
    assertThat(response.providerRef()).startsWith("paypal_mock_");
    assertThatThrownBy(() -> gateway.settle(response.providerRef(), mock)).isInstanceOf(IllegalStateException.class);
    assertThat(seen).isEmpty();
  }

  @Test
  void settleReturnsWhatPayPalSaidWasCaptured_andAgainWhenAlreadyCaptured() {
    routes.put("POST /v2/checkout/orders/ORDER1/capture", (b, s) -> new String[] {"201", captured("CAP1", "COMPLETED", "49.00", "USD")});
    WebhookResult first = gateway.settle("ORDER1", live);
    assertThat(first.status()).isEqualTo(GatewayStatus.CAPTURED);
    assertThat(first.amount()).isEqualByComparingTo("4900");
    assertThat(first.payload()).containsEntry("currency", "USD");
    assertThat(first.providerEventId()).isEqualTo("capture:CAP1");

    routes.put("POST /v2/checkout/orders/ORDER1/capture", (b, s) -> new String[] {"422", "{\"details\":[{\"issue\":\"ORDER_ALREADY_CAPTURED\"}]}"});
    routes.put("GET /v2/checkout/orders/ORDER1", (b, s) -> new String[] {"200", captured("CAP1", "COMPLETED", "49.00", "USD")});
    assertThat(gateway.settle("ORDER1", live).providerEventId()).isEqualTo("capture:CAP1");
  }

  @Test
  void anOrderTheBuyerHasNotApprovedIsNotCaptured_andOddIdsNeverReachAUrl() {
    routes.put("POST /v2/checkout/orders/ORDER1/capture", (b, s) -> new String[] {"422", "{\"details\":[{\"issue\":\"ORDER_NOT_APPROVED\"}]}"});
    assertThatThrownBy(() -> gateway.settle("ORDER1", live)).isInstanceOf(IllegalStateException.class).hasMessageContaining("not approved");
    seen.clear();
    assertThatThrownBy(() -> gateway.settle("../../v1/identity", live)).isInstanceOf(IllegalArgumentException.class);
    assertThat(seen).isEmpty();
  }

  @Test
  void aPendingCaptureIsNotMoney() {
    routes.put("POST /v2/checkout/orders/ORDER1/capture", (b, s) -> new String[] {"201", captured("CAP1", "PENDING", "49.00", "USD")});
    assertThat(gateway.settle("ORDER1", live).status()).isEqualTo(GatewayStatus.CREATED);
  }

  @Test
  void refundFindsTheCaptureThenRefundsIt() {
    routes.put("GET /v2/checkout/orders/ORDER1", (b, s) -> new String[] {"200", captured("CAP1", "COMPLETED", "49.00", "USD")});
    routes.put("POST /v2/payments/captures/CAP1/refund", (b, s) -> new String[] {"201", "{\"id\":\"REF1\",\"status\":\"COMPLETED\"}"});

    RefundResult full = gateway.refund(new RefundRequest("ORDER1", null, "within 7 days"), live);
    assertThat(full.providerRefundId()).isEqualTo("REF1");
    assertThat(full.amount()).isEqualByComparingTo("4900");
    assertThat(seen.get(1).body()).contains("within 7 days").doesNotContain("amount");

    RefundResult part = gateway.refund(new RefundRequest("ORDER1", new BigDecimal("1000"), null), live);
    assertThat(part.amount()).isEqualByComparingTo("1000");
    assertThat(seen.get(3).body()).contains("\"value\":\"10.00\"");
  }

  private static Map<String, String> signedHeaders() {
    return Map.of("paypal-transmission-id", "t1", "paypal-transmission-time", "2026-12-06T00:00:00Z", "paypal-transmission-sig", "sig",
      "paypal-cert-url", "https://api.paypal.com/cert", "paypal-auth-algo", "SHA256withRSA");
  }

  private static byte[] event(String type, String resourceId, String value) {
    return ("{\"id\":\"WH-EVT\",\"event_type\":\"" + type + "\",\"resource\":{\"id\":\"" + resourceId + "\",\"amount\":{\"currency_code\":\"USD\",\"value\":\"" + value
      + "\"},\"supplementary_data\":{\"related_ids\":{\"order_id\":\"ORDER1\"}}}}").getBytes(StandardCharsets.UTF_8);
  }

  @Test
  void aWebhookCountsOnlyWhenPayPalSaysItsSignatureIsGood() {
    routes.put("POST /v1/notifications/verify-webhook-signature", (b, s) -> new String[] {"200", "{\"verification_status\":\"SUCCESS\"}"});
    WebhookResult result = gateway.verifyAndParseWebhook(event("PAYMENT.CAPTURE.COMPLETED", "CAP1", "49.00"), signedHeaders(), live);
    assertThat(result.status()).isEqualTo(GatewayStatus.CAPTURED);
    assertThat(result.providerRef()).isEqualTo("ORDER1");
    assertThat(result.providerEventId()).isEqualTo("capture:CAP1");
    assertThat(result.amount()).isEqualByComparingTo("4900");
    assertThat(seen.get(0).body()).contains("\"webhook_id\":\"WH-1\"", "\"transmission_id\":\"t1\"");

    routes.put("POST /v1/notifications/verify-webhook-signature", (b, s) -> new String[] {"200", "{\"verification_status\":\"FAILURE\"}"});
    assertThatThrownBy(() -> gateway.verifyAndParseWebhook(event("PAYMENT.CAPTURE.COMPLETED", "CAP1", "49.00"), signedHeaders(), live))
      .isInstanceOf(WebhookVerificationException.class);
    assertThatThrownBy(() -> gateway.verifyAndParseWebhook(event("PAYMENT.CAPTURE.COMPLETED", "CAP1", "49.00"), Map.of(), live))
      .isInstanceOf(WebhookVerificationException.class);
    assertThatThrownBy(() -> gateway.verifyAndParseWebhook("not json".getBytes(StandardCharsets.UTF_8), signedHeaders(), live))
      .isInstanceOf(WebhookVerificationException.class);
  }

  @Test
  void refundsAndFailuresMapAcrossAndUnrelatedEventsChangeNothing() {
    routes.put("POST /v1/notifications/verify-webhook-signature", (b, s) -> new String[] {"200", "{\"verification_status\":\"SUCCESS\"}"});
    WebhookResult refunded = gateway.verifyAndParseWebhook(event("PAYMENT.CAPTURE.REFUNDED", "REF1", "10.00"), signedHeaders(), live);
    assertThat(refunded.status()).isEqualTo(GatewayStatus.REFUNDED);
    assertThat(refunded.providerEventId()).isEqualTo("refund:REF1");
    assertThat(gateway.verifyAndParseWebhook(event("PAYMENT.CAPTURE.DENIED", "CAP2", "49.00"), signedHeaders(), live).status()).isEqualTo(GatewayStatus.FAILED);
    WebhookResult other = gateway.verifyAndParseWebhook(event("CUSTOMER.DISPUTE.CREATED", "D1", "49.00"), signedHeaders(), live);
    assertThat(other.providerRef()).startsWith("ignored:");
  }
}
