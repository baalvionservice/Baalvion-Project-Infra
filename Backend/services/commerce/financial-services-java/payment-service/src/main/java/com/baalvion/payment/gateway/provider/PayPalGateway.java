package com.baalvion.payment.gateway.provider;

import com.baalvion.payment.gateway.exception.WebhookVerificationException;
import com.baalvion.payment.gateway.spi.GatewayChargeRequest;
import com.baalvion.payment.gateway.spi.GatewayChargeResponse;
import com.baalvion.payment.gateway.spi.GatewayStatus;
import com.baalvion.payment.gateway.spi.PaymentGateway;
import com.baalvion.payment.gateway.spi.ProviderConfig;
import com.baalvion.payment.gateway.spi.RefundRequest;
import com.baalvion.payment.gateway.spi.RefundResult;
import com.baalvion.payment.gateway.spi.WebhookResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * PayPal (Orders v2) adapter — live implementation of the {@link PaymentGateway} SPI.
 *
 * <p>PayPal is a <strong>create-order → buyer approval redirect → server-side capture</strong> flow:
 * <ul>
 *   <li><b>initiate</b>: {@code POST /v2/checkout/orders} (intent CAPTURE). The response carries a
 *       {@code payer-action}/{@code approve} link; the browser is redirected there. The PayPal order id is
 *       the {@code providerRef}. {@code PayPal-Request-Id} is set to the Idempotency-Key so a retried
 *       create never produces a second order.</li>
 *   <li><b>capture</b>: {@code POST /v2/checkout/orders/{id}/capture}, called after the buyer returns.
 *       Status is only CAPTURED when PayPal says the capture is {@code COMPLETED}; a pending capture
 *       (e.g. under review) stays CREATED and is settled by the webhook later.</li>
 *   <li><b>refund</b>: {@code POST /v2/payments/captures/{captureId}/refund}; the capture id is read
 *       back from the order.</li>
 *   <li><b>verifyAndParseWebhook</b>: PayPal signs with a certificate chain, so verification is delegated
 *       to PayPal's own {@code /v1/notifications/verify-webhook-signature} using the configured webhook id.
 *       Anything other than {@code SUCCESS} is rejected. An unconfigured webhook id fails closed.</li>
 * </ul>
 *
 * <p>Amounts cross the SPI in MINOR units; PayPal wants a decimal string in the currency's major unit,
 * with zero decimals for JPY/HUF/TWD. Currencies PayPal cannot settle are refused up front with a clear
 * error rather than failing at the last step of checkout.
 *
 * <p>Secrets ({@code clientId}, {@code clientSecret}, {@code webhookId}) come per call from the
 * {@link ProviderConfig}. Base URL defaults to the SANDBOX host; production sets
 * {@code https://api-m.paypal.com}.
 */
@Slf4j
@Component
public class PayPalGateway implements PaymentGateway {

  static final String PROVIDER = "paypal";
  private static final String DEFAULT_BASE_URL = "https://api-m.sandbox.paypal.com";
  private static final String LIVE_BASE_URL = "https://api-m.paypal.com";
  private static final int CONNECT_TIMEOUT_MS = 5_000;
  private static final int READ_TIMEOUT_MS = 20_000;
  private static final long TOKEN_SKEW_SECONDS = 60;

  /** Currencies PayPal can settle (https://developer.paypal.com/docs/reports/reference/paypal-supported-currencies/). */
  static final Set<String> SUPPORTED_CURRENCIES = Set.of(
    "AUD", "BRL", "CAD", "CNY", "CZK", "DKK", "EUR", "HKD", "HUF", "ILS", "JPY", "MYR", "MXN",
    "TWD", "NZD", "NOK", "PHP", "PLN", "GBP", "SGD", "SEK", "CHF", "THB", "USD");
  /** PayPal rejects fractional amounts for these. */
  private static final Set<String> ZERO_DECIMAL = Set.of("JPY", "HUF", "TWD");

  private final RestClient restClient;
  private final ObjectMapper objectMapper;
  private final Map<String, CachedToken> tokens = new ConcurrentHashMap<>();

  private record CachedToken(String value, long expiresAtEpochSec) {}

  public PayPalGateway(ObjectMapper objectMapper) {
    this.objectMapper = objectMapper;
    HttpClient httpClient = HttpClient.newBuilder()
      .followRedirects(HttpClient.Redirect.NORMAL)
      .connectTimeout(Duration.ofMillis(CONNECT_TIMEOUT_MS))
      .build();
    JdkClientHttpRequestFactory rf = new JdkClientHttpRequestFactory(httpClient);
    rf.setReadTimeout(Duration.ofMillis(READ_TIMEOUT_MS));
    this.restClient = RestClient.builder().requestFactory(rf).build();
  }

  @Override
  public String name() {
    return PROVIDER;
  }

  // ---------------------------------------------------------------- initiate (create order)

  @Override
  public GatewayChargeResponse initiate(GatewayChargeRequest request, ProviderConfig config) {
    Objects.requireNonNull(request, "request");
    Objects.requireNonNull(config, "config");
    String currency = requireSupportedCurrency(request.currency());
    String value = toMajor(request.amount(), currency);

    if (config.mock()) {
      String id = "PPO_MOCK_" + Integer.toHexString(Objects.hash(request.orderRef(), request.idempotencyKey(), value, currency));
      return new GatewayChargeResponse(PROVIDER, id, GatewayStatus.CREATED,
        clientParams(id, "https://www.sandbox.paypal.com/checkoutnow?token=" + id, config), "{\"mocked\":true}");
    }

    Map<String, Object> amount = new LinkedHashMap<>();
    amount.put("currency_code", currency);
    amount.put("value", value);

    Map<String, Object> unit = new LinkedHashMap<>();
    if (request.orderRef() != null && !request.orderRef().isBlank()) {
      unit.put("reference_id", truncate(request.orderRef(), 256));
      unit.put("custom_id", truncate(request.orderRef(), 127));
    }
    unit.put("amount", amount);

    Map<String, Object> context = new LinkedHashMap<>();
    context.put("user_action", "PAY_NOW");
    context.put("shipping_preference", "NO_SHIPPING");
    String brand = request.metadata().get("brandName");
    if (brand != null && !brand.isBlank()) context.put("brand_name", truncate(brand, 127));
    String returnUrl = request.metadata().get("returnUrl");
    String cancelUrl = request.metadata().get("cancelUrl");
    if (returnUrl != null && !returnUrl.isBlank()) context.put("return_url", returnUrl);
    if (cancelUrl != null && !cancelUrl.isBlank()) context.put("cancel_url", cancelUrl);

    Map<String, Object> body = new LinkedHashMap<>();
    body.put("intent", "CAPTURE");
    body.put("purchase_units", java.util.List.of(unit));
    body.put("payment_source", Map.of("paypal", Map.of("experience_context", context)));

    String raw = send(config, "POST", "/v2/checkout/orders", body, request.idempotencyKey(), "order create");
    JsonNode data = readTree(raw, "order create");
    String orderId = text(data, "id");
    if (orderId == null) {
      throw new IllegalStateException("paypal order create returned no id");
    }
    String approvalUrl = linkHref(data, "payer-action");
    if (approvalUrl == null) approvalUrl = linkHref(data, "approve");
    if (approvalUrl == null) {
      throw new IllegalStateException("paypal order create returned no approval link");
    }
    return new GatewayChargeResponse(PROVIDER, orderId, GatewayStatus.CREATED,
      clientParams(orderId, approvalUrl, config), raw);
  }

  // ---------------------------------------------------------------- capture

  @Override
  public GatewayChargeResponse capture(String providerRef, ProviderConfig config) {
    requireRef(providerRef, "capture");
    Objects.requireNonNull(config, "config");
    if (config.mock()) {
      return new GatewayChargeResponse(PROVIDER, providerRef, GatewayStatus.CAPTURED, Map.of(), "{\"mocked\":true}");
    }
    String raw;
    try {
      raw = send(config, "POST", "/v2/checkout/orders/" + providerRef + "/capture", Map.of(), "cap-" + providerRef, "order capture");
    } catch (IllegalStateException e) {
      // A second capture call (page reload, webhook raced us) answers 422 ORDER_ALREADY_CAPTURED:
      // that is a success state, so read the order instead of surfacing an error.
      if (e.getMessage() != null && e.getMessage().contains("HTTP 422")) {
        return fetchStatus(providerRef, config);
      }
      throw e;
    }
    JsonNode order = readTree(raw, "order capture");
    GatewayStatus status = orderStatus(order);
    return new GatewayChargeResponse(PROVIDER, providerRef, status, status == GatewayStatus.CAPTURED ? captureFacts(order) : Map.of(), raw);
  }

  // ---------------------------------------------------------------- refund

  @Override
  public RefundResult refund(RefundRequest request, ProviderConfig config) {
    Objects.requireNonNull(request, "request");
    Objects.requireNonNull(config, "config");
    requireRef(request.providerRef(), "refund");
    if (config.mock()) {
      return new RefundResult(PROVIDER, "PPR_MOCK_" + Integer.toHexString(Objects.hash(request.providerRef(), request.amount())),
        GatewayStatus.REFUNDED, request.amount(), "{\"mocked\":true}");
    }

    JsonNode order = readTree(send(config, "GET", "/v2/checkout/orders/" + request.providerRef(), null, null, "order fetch"), "order fetch");
    JsonNode capture = order.path("purchase_units").path(0).path("payments").path("captures").path(0);
    String captureId = text(capture, "id");
    if (captureId == null) {
      throw new IllegalStateException("paypal order " + request.providerRef() + " has no capture to refund");
    }
    String currency = text(capture.path("amount"), "currency_code");

    Map<String, Object> body = new LinkedHashMap<>();
    if (request.amount() != null) {
      Map<String, Object> amount = new LinkedHashMap<>();
      amount.put("currency_code", currency);
      amount.put("value", toMajor(request.amount(), currency));
      body.put("amount", amount);
    }
    if (request.reason() != null && !request.reason().isBlank()) {
      body.put("note_to_payer", truncate(request.reason(), 255));
    }
    String raw = send(config, "POST", "/v2/payments/captures/" + captureId + "/refund", body,
      "refund-" + captureId + "-" + (request.amount() == null ? "full" : request.amount().toPlainString()), "refund");
    String refundId = text(readTree(raw, "refund"), "id");
    return new RefundResult(PROVIDER, refundId, GatewayStatus.REFUNDED, request.amount(), raw);
  }

  // ---------------------------------------------------------------- fetchStatus

  @Override
  public GatewayChargeResponse fetchStatus(String providerRef, ProviderConfig config) {
    requireRef(providerRef, "fetchStatus");
    Objects.requireNonNull(config, "config");
    if (config.mock()) {
      return new GatewayChargeResponse(PROVIDER, providerRef, GatewayStatus.CREATED, Map.of(), "{\"mocked\":true}");
    }
    String raw = send(config, "GET", "/v2/checkout/orders/" + providerRef, null, null, "order fetch");
    JsonNode order = readTree(raw, "order fetch");
    GatewayStatus status = orderStatus(order);
    return new GatewayChargeResponse(PROVIDER, providerRef, status, status == GatewayStatus.CAPTURED ? captureFacts(order) : Map.of(), raw);
  }

  // ---------------------------------------------------------------- webhook verify + parse

  @Override
  public WebhookResult verifyAndParseWebhook(byte[] rawBody, Map<String, String> headers, ProviderConfig config) {
    Objects.requireNonNull(config, "config");
    String raw = rawBody == null ? "" : new String(rawBody, StandardCharsets.UTF_8);
    String webhookId = config.secret("webhookId");
    if (webhookId == null || webhookId.isBlank()) {
      throw new WebhookVerificationException("paypal webhookId is not configured; refusing unverified webhook");
    }
    String transmissionId = header(headers, "paypal-transmission-id");
    String transmissionTime = header(headers, "paypal-transmission-time");
    String transmissionSig = header(headers, "paypal-transmission-sig");
    String certUrl = header(headers, "paypal-cert-url");
    String authAlgo = header(headers, "paypal-auth-algo");
    if (isBlank(transmissionId) || isBlank(transmissionTime) || isBlank(transmissionSig)
        || isBlank(certUrl) || isBlank(authAlgo)) {
      throw new WebhookVerificationException("paypal webhook is missing transmission headers");
    }

    JsonNode event = readTree(raw, "webhook");
    Map<String, Object> verify = new LinkedHashMap<>();
    verify.put("auth_algo", authAlgo);
    verify.put("cert_url", certUrl);
    verify.put("transmission_id", transmissionId);
    verify.put("transmission_sig", transmissionSig);
    verify.put("transmission_time", transmissionTime);
    verify.put("webhook_id", webhookId);
    verify.put("webhook_event", event);

    String verdict;
    try {
      verdict = text(readTree(send(config, "POST", "/v1/notifications/verify-webhook-signature", verify, null, "webhook verify"),
        "webhook verify"), "verification_status");
    } catch (IllegalStateException e) {
      throw new WebhookVerificationException("paypal webhook verification call failed");
    }
    if (!"SUCCESS".equals(verdict)) {
      throw new WebhookVerificationException("paypal webhook signature rejected");
    }
    return parse(event, config);
  }

  private WebhookResult parse(JsonNode event, ProviderConfig config) {
    String type = event.path("event_type").asText("");
    JsonNode resource = event.path("resource");
    // Dedup on the capture/refund id, not PayPal's per-delivery event id: the server-side capture and
    // the webhook then describe the same capture and fulfil it exactly once.
    String eventId = firstNonNull(text(resource, "id"), text(event, "id"));

    GatewayStatus status;
    switch (type) {
      case "PAYMENT.CAPTURE.COMPLETED" -> status = GatewayStatus.CAPTURED;
      case "PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.DECLINED" -> status = GatewayStatus.FAILED;
      case "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED" -> status = GatewayStatus.REFUNDED;
      default -> {
        // Events we do not act on (CHECKOUT.ORDER.APPROVED, PENDING, ...). A null providerRef makes
        // GatewayService log "unknown charge" and return, so they can never regress a captured charge.
        return new WebhookResult(PROVIDER, null, eventId, type, GatewayStatus.CREATED, null, Map.of("type", type));
      }
    }

    String orderId = text(resource.path("supplementary_data").path("related_ids"), "order_id");
    if (orderId == null && status == GatewayStatus.REFUNDED) {
      orderId = orderIdForRefund(resource, config);
    }
    String currency = text(resource.path("amount"), "currency_code");
    BigDecimal amount = null;
    String value = text(resource.path("amount"), "value");
    if (value != null && currency != null) {
      amount = toMinor(new BigDecimal(value), currency);
    }

    Map<String, Object> parsed = new LinkedHashMap<>();
    parsed.put("type", type);
    parsed.put("providerOrderId", orderId);
    parsed.put("providerPaymentId", text(resource, "id"));
    parsed.put("currency", currency);
    if (amount != null) parsed.put("amount", amount.longValue());
    return new WebhookResult(PROVIDER, orderId, eventId, type, status, amount, parsed);
  }

  /** A refund resource does not name the order; follow its "up" link to the capture, which does. */
  private String orderIdForRefund(JsonNode refund, ProviderConfig config) {
    String up = linkHref(refund, "up");
    if (up == null) return null;
    int idx = up.indexOf("/v2/");
    if (idx < 0) return null;
    try {
      JsonNode capture = readTree(send(config, "GET", up.substring(idx), null, null, "capture fetch"), "capture fetch");
      return text(capture.path("supplementary_data").path("related_ids"), "order_id");
    } catch (RuntimeException e) {
      log.warn("PayPal refund webhook: could not resolve order for refund {}", text(refund, "id"));
      return null;
    }
  }

  // ---------------------------------------------------------------- status mapping

  private static GatewayStatus orderStatus(JsonNode order) {
    String status = order.path("status").asText("");
    if ("COMPLETED".equals(status)) {
      // An order can be COMPLETED while its capture is still PENDING (e.g. manual review); only a
      // COMPLETED capture is money received.
      String capture = order.path("purchase_units").path(0).path("payments").path("captures").path(0).path("status").asText("COMPLETED");
      return "COMPLETED".equals(capture) ? GatewayStatus.CAPTURED
        : ("DECLINED".equals(capture) || "FAILED".equals(capture)) ? GatewayStatus.FAILED : GatewayStatus.CREATED;
    }
    if ("VOIDED".equals(status)) return GatewayStatus.FAILED;
    return GatewayStatus.CREATED;
  }

  /**
   * What PayPal actually captured, so the service can validate it against the recorded charge before it
   * marks anything paid: the capture id (also the dedup key shared with the webhook), the amount in MINOR
   * units and the currency.
   */
  private static Map<String, String> captureFacts(JsonNode order) {
    JsonNode capture = order.path("purchase_units").path(0).path("payments").path("captures").path(0);
    String id = text(capture, "id");
    String value = text(capture.path("amount"), "value");
    String currency = text(capture.path("amount"), "currency_code");
    Map<String, String> facts = new LinkedHashMap<>();
    if (id != null && value != null && currency != null) {
      facts.put("captureId", id);
      facts.put("capturedAmountMinor", toMinor(new BigDecimal(value), currency).toPlainString());
      facts.put("capturedCurrency", currency);
    }
    return facts;
  }

  // ---------------------------------------------------------------- amounts

  static String requireSupportedCurrency(String currency) {
    String c = currency == null ? "" : currency.toUpperCase(Locale.ROOT);
    if (!SUPPORTED_CURRENCIES.contains(c)) {
      throw new IllegalArgumentException("PayPal cannot settle currency '" + c + "'");
    }
    return c;
  }

  static String toMajor(BigDecimal minor, String currency) {
    if (minor == null || minor.signum() <= 0) {
      throw new IllegalArgumentException("amount must be positive");
    }
    int exp = ZERO_DECIMAL.contains(currency) ? 0 : 2;
    return minor.movePointLeft(exp).setScale(exp, RoundingMode.UNNECESSARY).toPlainString();
  }

  static BigDecimal toMinor(BigDecimal major, String currency) {
    int exp = ZERO_DECIMAL.contains(currency) ? 0 : 2;
    return major.movePointRight(exp).setScale(0, RoundingMode.HALF_UP);
  }

  // ---------------------------------------------------------------- HTTP + auth

  private String accessToken(ProviderConfig config) {
    String clientId = requireSecret(config.secret("clientId"), "paypal clientId");
    String clientSecret = requireSecret(config.secret("clientSecret"), "paypal clientSecret");
    String base = baseUrl(config);
    String cacheKey = base + "|" + clientId;
    long now = System.currentTimeMillis() / 1000;
    CachedToken cached = tokens.get(cacheKey);
    if (cached != null && cached.expiresAtEpochSec() - TOKEN_SKEW_SECONDS > now) {
      return cached.value();
    }
    String basic = Base64.getEncoder().encodeToString((clientId + ":" + clientSecret).getBytes(StandardCharsets.UTF_8));
    try {
      String raw = restClient.post()
        .uri(base + "/v1/oauth2/token")
        .header("Authorization", "Basic " + basic)
        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
        .body("grant_type=client_credentials")
        .retrieve()
        .body(String.class);
      JsonNode data = readTree(raw, "token");
      String token = text(data, "access_token");
      if (token == null) throw new IllegalStateException("paypal token response had no access_token");
      tokens.put(cacheKey, new CachedToken(token, now + data.path("expires_in").asLong(300)));
      return token;
    } catch (RestClientResponseException e) {
      log.warn("PayPal token request failed: HTTP {}", e.getStatusCode().value());
      throw new IllegalStateException("paypal auth failed (HTTP " + e.getStatusCode().value() + ")", e);
    }
  }

  private String send(ProviderConfig config, String method, String path, Object body, String requestId, String label) {
    try {
      RestClient.RequestBodySpec spec = restClient.method(org.springframework.http.HttpMethod.valueOf(method))
        .uri(baseUrl(config) + path)
        .header("Authorization", "Bearer " + accessToken(config))
        .header("Prefer", "return=representation")
        .contentType(MediaType.APPLICATION_JSON);
      if (requestId != null && !requestId.isBlank()) {
        spec = spec.header("PayPal-Request-Id", truncate(requestId, 108));
      }
      if (body != null) {
        spec = spec.body(objectMapper.writeValueAsString(body));
      }
      String raw = spec.retrieve().body(String.class);
      if (raw == null || raw.isBlank()) {
        throw new IllegalStateException("paypal " + label + " returned an empty body");
      }
      return raw;
    } catch (RestClientResponseException e) {
      log.warn("PayPal {} failed: HTTP {} {}", label, e.getStatusCode().value(), truncate(e.getResponseBodyAsString(), 300));
      throw new IllegalStateException("paypal " + label + " failed (HTTP " + e.getStatusCode().value() + ")", e);
    } catch (IllegalStateException e) {
      throw e;
    } catch (Exception e) {
      log.warn("PayPal {} transport error: {}", label, e.getMessage());
      throw new IllegalStateException("paypal " + label + " transport error", e);
    }
  }

  /**
   * An explicit {@code baseUrl} wins. Without one, a tenant whose vault entry says {@code mode=live} gets
   * PayPal production — never the sandbox default, which would silently take "live" payments into a test
   * account. Anything else (including no config at all) stays on the sandbox.
   */
  private static String baseUrl(ProviderConfig config) {
    String configured = config.configString("baseUrl");
    String base = (configured != null && !configured.isBlank()) ? configured
      : "live".equals(config.configString("mode")) ? LIVE_BASE_URL : DEFAULT_BASE_URL;
    return base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
  }

  // ---------------------------------------------------------------- misc helpers

  /** Non-secret params for the client: where to send the buyer, plus the public client id for the JS SDK. */
  private static Map<String, String> clientParams(String orderId, String approvalUrl, ProviderConfig config) {
    Map<String, String> params = new LinkedHashMap<>();
    params.put("orderId", orderId);
    params.put("approvalUrl", approvalUrl);
    String clientId = config.secret("clientId");
    if (clientId != null && !clientId.isBlank()) params.put("clientId", clientId);
    params.put("mode", baseUrl(config).contains("sandbox") ? "sandbox" : "live");
    return params;
  }

  private JsonNode readTree(String raw, String label) {
    try {
      return objectMapper.readTree(raw);
    } catch (Exception e) {
      throw new IllegalStateException("paypal " + label + " returned non-JSON body", e);
    }
  }

  private static String linkHref(JsonNode node, String rel) {
    for (JsonNode link : node.path("links")) {
      if (rel.equals(link.path("rel").asText())) {
        String href = link.path("href").asText("");
        if (!href.isEmpty()) return href;
      }
    }
    return null;
  }

  private static void requireRef(String ref, String op) {
    if (ref == null || ref.isBlank()) {
      throw new IllegalArgumentException("paypal " + op + " requires a providerRef (order id)");
    }
  }

  private static String requireSecret(String value, String label) {
    if (value == null || value.isBlank()) {
      throw new IllegalStateException(label + " is not configured");
    }
    return value;
  }

  private static String firstNonNull(String a, String b) {
    return a != null ? a : b;
  }

  private static boolean isBlank(String s) {
    return s == null || s.isBlank();
  }

  private static String truncate(String s, int max) {
    return s == null || s.length() <= max ? s : s.substring(0, max);
  }

  private static String header(Map<String, String> headers, String name) {
    if (headers == null) return null;
    String direct = headers.get(name);
    if (direct != null) return direct;
    for (Map.Entry<String, String> e : headers.entrySet()) {
      if (e.getKey() != null && e.getKey().equalsIgnoreCase(name)) return e.getValue();
    }
    return null;
  }

  private static String text(JsonNode node, String field) {
    if (node == null) return null;
    JsonNode v = node.get(field);
    if (v == null || v.isNull() || !v.isValueNode()) return null;
    String s = v.asText();
    return s.isEmpty() ? null : s;
  }
}
