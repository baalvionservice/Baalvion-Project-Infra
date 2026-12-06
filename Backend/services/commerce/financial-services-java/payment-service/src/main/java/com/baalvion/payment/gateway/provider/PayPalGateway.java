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
import com.fasterxml.jackson.databind.node.ObjectNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * PayPal Orders v2.
 *
 * <p>The buyer is sent to PayPal to approve the order, comes back, and then THIS service captures
 * it with its own credentials. A browser saying "paid" counts for nothing: the capture reply from
 * PayPal (or a PayPal-signed webhook) is the only thing that moves a charge to CAPTURED, and its
 * amount and currency are checked against the recorded charge before anything is fulfilled.
 *
 * <p>PayPal cannot charge every currency (it cannot charge Indian rupees, for one). An unsupported
 * currency is refused rather than converted: no exchange rate is made up here.
 *
 * <p>Secrets by name: {@code clientId}, {@code clientSecret}, {@code webhookId}.
 */
@Slf4j
@Component
public class PayPalGateway implements PaymentGateway {

  static final String PROVIDER = "paypal";
  private static final String LIVE_BASE = "https://api-m.paypal.com";
  /** The 24 currencies PayPal accepts for these orders. */
  static final Set<String> CURRENCIES = Set.of("AUD", "BRL", "CAD", "CNY", "CZK", "DKK", "EUR", "HKD", "HUF", "ILS", "JPY",
    "MYR", "MXN", "TWD", "NZD", "NOK", "PHP", "PLN", "GBP", "SGD", "SEK", "CHF", "THB", "USD");
  /** PayPal takes these without decimals. */
  private static final Set<String> NO_DECIMALS = Set.of("JPY", "HUF", "TWD");
  private static final int MAX_REQUEST_ID = 100;

  private record Token(String value, long expiresAt) {}

  private final ObjectMapper objectMapper;
  private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
  private final Map<String, Token> tokens = new ConcurrentHashMap<>();

  public PayPalGateway(ObjectMapper objectMapper) {
    this.objectMapper = objectMapper;
  }

  @Override
  public String name() {
    return PROVIDER;
  }

  // ------------------------------------------------------------------ money

  static int exponent(String currency) {
    return NO_DECIMALS.contains(currency) ? 0 : 2;
  }

  static String requireCurrency(String currency) {
    String code = currency == null ? "" : currency.toUpperCase(Locale.ROOT);
    if (!CURRENCIES.contains(code)) {
      throw new IllegalArgumentException("PayPal cannot charge in " + code + ". Choose another payment method.");
    }
    return code;
  }

  static String toMajor(BigDecimal minor, String currency) {
    int digits = exponent(currency);
    return minor.movePointLeft(digits).setScale(digits, RoundingMode.UNNECESSARY).toPlainString();
  }

  static BigDecimal toMinor(String major, String currency) {
    return new BigDecimal(major).movePointRight(exponent(currency)).setScale(0, RoundingMode.UNNECESSARY);
  }

  // ------------------------------------------------------------------ initiate

  @Override
  public GatewayChargeResponse initiate(GatewayChargeRequest request, ProviderConfig config) {
    String currency = requireCurrency(request.currency());
    String value = toMajor(request.amount(), currency);
    String returnUrl = webAddress(request.metadata().get("returnUrl"), "returnUrl");
    String cancelUrl = webAddress(request.metadata().getOrDefault("cancelUrl", request.metadata().get("returnUrl")), "cancelUrl");
    String reference = request.orderRef() == null || request.orderRef().isBlank() ? "order" : request.orderRef();

    if (config.mock()) {
      String id = "paypal_mock_" + sha256(reference + ":" + value + ":" + currency).substring(0, 16);
      return new GatewayChargeResponse(PROVIDER, id, GatewayStatus.CREATED,
        Map.of("orderId", id, "approveUrl", returnUrl, "mode", "test"), "{\"mocked\":true}");
    }

    ObjectNode body = objectMapper.createObjectNode().put("intent", "CAPTURE");
    ObjectNode unit = body.putArray("purchase_units").addObject();
    unit.put("reference_id", cut(reference, 256));
    unit.put("invoice_id", cut(reference, 127));
    unit.putObject("amount").put("currency_code", currency).put("value", value);
    ObjectNode experience = body.putObject("payment_source").putObject("paypal").putObject("experience_context");
    experience.put("return_url", returnUrl).put("cancel_url", cancelUrl).put("user_action", "PAY_NOW").put("shipping_preference", "NO_SHIPPING");

    Reply reply = call(config, "POST", "/v2/checkout/orders", body, requestId(request.idempotencyKey()));
    JsonNode order = ok(reply, "order create");
    String id = text(order, "id");
    String approve = null;
    for (JsonNode link : order.path("links")) {
      String rel = text(link, "rel");
      if ("payer-action".equals(rel) || "approve".equals(rel)) {
        approve = text(link, "href");
      }
    }
    if (id == null || approve == null) {
      throw new IllegalStateException("paypal order create returned no approval link");
    }
    return new GatewayChargeResponse(PROVIDER, id, GatewayStatus.CREATED,
      Map.of("orderId", id, "approveUrl", approve, "mode", base(config).equals(LIVE_BASE) ? "live" : "sandbox"), reply.body());
  }

  // ------------------------------------------------------------------ capture

  /** Takes the money for an order the buyer has approved. The reply is what counts. */
  @Override
  public GatewayChargeResponse capture(String providerRef, ProviderConfig config) {
    Capture captured = captureOrder(providerRef, config);
    return new GatewayChargeResponse(PROVIDER, providerRef, captured.status(), Map.of(), captured.raw());
  }

  /**
   * Captures the order and returns it as an authenticated event, with the amount PayPal reports.
   * The id is the same one a PayPal webhook for this capture yields, so the two never both apply.
   */
  @Override
  public WebhookResult settle(String providerRef, ProviderConfig config) {
    if (config.mock()) {
      throw new IllegalStateException("PayPal is in test mode here, so nothing can be captured");
    }
    Capture captured = captureOrder(providerRef, config);
    if (captured.id() == null) {
      throw new IllegalStateException("PayPal has no capture for this order yet");
    }
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("currency", captured.currency());
    payload.put("captureId", captured.id());
    return new WebhookResult(PROVIDER, providerRef, "capture:" + captured.id(), "PAYMENT.CAPTURE." + captured.rawStatus(),
      captured.status(), captured.minor(), payload);
  }

  private record Capture(String id, String rawStatus, GatewayStatus status, BigDecimal minor, String currency, String raw) {}

  private Capture captureOrder(String orderId, ProviderConfig config) {
    String id = safeId(orderId);
    Reply reply = call(config, "POST", "/v2/checkout/orders/" + id + "/capture", objectMapper.createObjectNode(), "capture-" + cut(id, 60));
    if (reply.status() == 422 && reply.body().contains("ORDER_ALREADY_CAPTURED")) {
      reply = call(config, "GET", "/v2/checkout/orders/" + id, null, null);
    } else if (reply.status() == 422) {
      throw new IllegalStateException("The buyer has not approved this PayPal order yet");
    }
    return readCapture(ok(reply, "capture"), reply.body());
  }

  private Capture readCapture(JsonNode order, String raw) {
    JsonNode capture = order.path("purchase_units").path(0).path("payments").path("captures").path(0);
    if (capture.isMissingNode()) {
      return new Capture(null, "NONE", orderStatus(order), null, null, raw);
    }
    String currency = text(capture.path("amount"), "currency_code");
    String value = text(capture.path("amount"), "value");
    BigDecimal minor = currency != null && value != null && CURRENCIES.contains(currency) ? toMinor(value, currency) : null;
    String status = text(capture, "status");
    GatewayStatus mapped = switch (status == null ? "" : status) {
      case "COMPLETED" -> GatewayStatus.CAPTURED;
      case "DECLINED", "FAILED" -> GatewayStatus.FAILED;
      case "REFUNDED", "PARTIALLY_REFUNDED" -> GatewayStatus.REFUNDED;
      default -> GatewayStatus.CREATED; // PENDING: PayPal is holding it; a webhook finishes the story
    };
    return new Capture(text(capture, "id"), status == null ? "UNKNOWN" : status, mapped, minor, currency, raw);
  }

  private static GatewayStatus orderStatus(JsonNode order) {
    return "VOIDED".equals(text(order, "status")) ? GatewayStatus.FAILED : GatewayStatus.CREATED;
  }

  // ------------------------------------------------------------------ status, refund

  @Override
  public GatewayChargeResponse fetchStatus(String providerRef, ProviderConfig config) {
    if (config.mock()) {
      return new GatewayChargeResponse(PROVIDER, providerRef, GatewayStatus.CREATED, Map.of(), "{\"mocked\":true}");
    }
    Reply reply = call(config, "GET", "/v2/checkout/orders/" + safeId(providerRef), null, null);
    Capture captured = readCapture(ok(reply, "order read"), reply.body());
    return new GatewayChargeResponse(PROVIDER, providerRef, captured.status(), Map.of(), reply.body());
  }

  @Override
  public RefundResult refund(RefundRequest request, ProviderConfig config) {
    if (config.mock()) {
      String id = "paypal_refund_mock_" + sha256(request.providerRef() + ":" + request.amount()).substring(0, 12);
      return new RefundResult(PROVIDER, id, GatewayStatus.REFUNDED, request.amount(), "{\"mocked\":true}");
    }
    Reply order = call(config, "GET", "/v2/checkout/orders/" + safeId(request.providerRef()), null, null);
    Capture captured = readCapture(ok(order, "order read"), order.body());
    if (captured.id() == null || captured.minor() == null) {
      throw new IllegalStateException("There is no captured payment to refund on this PayPal order");
    }
    ObjectNode body = objectMapper.createObjectNode();
    if (request.amount() != null) {
      body.putObject("amount").put("currency_code", captured.currency()).put("value", toMajor(request.amount(), captured.currency()));
    }
    if (request.reason() != null && !request.reason().isBlank()) {
      body.put("note_to_payer", cut(request.reason(), 255));
    }
    String key = "refund-" + captured.id() + "-" + (request.amount() == null ? "full" : request.amount().toPlainString());
    Reply reply = call(config, "POST", "/v2/payments/captures/" + safeId(captured.id()) + "/refund", body, key);
    JsonNode done = ok(reply, "refund");
    BigDecimal minor = request.amount() != null ? request.amount() : captured.minor();
    return new RefundResult(PROVIDER, text(done, "id"), GatewayStatus.REFUNDED, minor, reply.body());
  }

  // ------------------------------------------------------------------ webhook

  /** PayPal signs its events with a certificate, so PayPal itself is asked to check the signature. */
  @Override
  public WebhookResult verifyAndParseWebhook(byte[] rawBody, Map<String, String> headers, ProviderConfig config) {
    String webhookId = config.secret("webhookId");
    String id = headers.get("paypal-transmission-id");
    String time = headers.get("paypal-transmission-time");
    String signature = headers.get("paypal-transmission-sig");
    String cert = headers.get("paypal-cert-url");
    String algorithm = headers.get("paypal-auth-algo");
    if (webhookId == null || webhookId.isBlank() || id == null || time == null || signature == null || cert == null || algorithm == null) {
      throw new WebhookVerificationException("paypal webhook is missing its signature headers or webhook id");
    }
    JsonNode event;
    try {
      event = objectMapper.readTree(rawBody);
    } catch (IOException e) {
      throw new WebhookVerificationException("paypal webhook body is not JSON", e);
    }
    ObjectNode check = objectMapper.createObjectNode();
    check.put("auth_algo", algorithm).put("cert_url", cert).put("transmission_id", id).put("transmission_sig", signature)
      .put("transmission_time", time).put("webhook_id", webhookId).set("webhook_event", event);
    Reply reply = call(config, "POST", "/v1/notifications/verify-webhook-signature", check, null);
    if (reply.status() / 100 != 2 || !"SUCCESS".equals(text(parse(reply.body()), "verification_status"))) {
      throw new WebhookVerificationException("paypal webhook signature was not accepted");
    }
    return parseEvent(event);
  }

  private WebhookResult parseEvent(JsonNode event) {
    String type = text(event, "event_type");
    JsonNode resource = event.path("resource");
    String order = text(resource.path("supplementary_data").path("related_ids"), "order_id");
    String currency = text(resource.path("amount"), "currency_code");
    String value = text(resource.path("amount"), "value");
    BigDecimal minor = currency != null && value != null && CURRENCIES.contains(currency) ? toMinor(value, currency) : null;
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("currency", currency);
    payload.put("captureId", text(resource, "id"));
    String resourceId = text(resource, "id");

    GatewayStatus status = switch (type == null ? "" : type) {
      case "PAYMENT.CAPTURE.COMPLETED" -> GatewayStatus.CAPTURED;
      case "PAYMENT.CAPTURE.DENIED", "PAYMENT.CAPTURE.DECLINED" -> GatewayStatus.FAILED;
      case "PAYMENT.CAPTURE.REFUNDED", "PAYMENT.CAPTURE.REVERSED" -> GatewayStatus.REFUNDED;
      default -> null;
    };
    if (status == null || order == null || resourceId == null) {
      // Authentic but of no interest (or not tied to an order): acknowledged, changes nothing.
      return new WebhookResult(PROVIDER, "ignored:" + type, "event:" + text(event, "id"), type, GatewayStatus.CREATED, null, payload);
    }
    String kind = status == GatewayStatus.REFUNDED ? "refund:" : "capture:";
    return new WebhookResult(PROVIDER, order, kind + resourceId, type, status, minor, payload);
  }

  // ------------------------------------------------------------------ HTTP

  private record Reply(int status, String body) {}

  private String base(ProviderConfig config) {
    return config.baseUrlOr(LIVE_BASE).replaceAll("/+$", "");
  }

  private Reply call(ProviderConfig config, String method, String path, JsonNode body, String requestId) {
    String id = requireSecret(config.secret("clientId"), "paypal clientId");
    String secret = requireSecret(config.secret("clientSecret"), "paypal clientSecret");
    for (int attempt = 0; attempt < 2; attempt++) {
      String token = accessToken(config, id, secret, attempt > 0);
      HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(base(config) + path)).timeout(Duration.ofSeconds(30))
        .header("Authorization", "Bearer " + token).header("Content-Type", "application/json");
      if (requestId != null) {
        builder.header("PayPal-Request-Id", requestId);
      }
      builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body.toString()));
      Reply reply = send(builder.build());
      // A token revoked early: fetch a fresh one once.
      if (reply.status() != 401 || attempt > 0) {
        return reply;
      }
    }
    throw new IllegalStateException("paypal request failed");
  }

  private String accessToken(ProviderConfig config, String id, String secret, boolean fresh) {
    String key = base(config) + "|" + id;
    Token cached = tokens.get(key);
    if (!fresh && cached != null && cached.expiresAt() > System.currentTimeMillis() + 60_000) {
      return cached.value();
    }
    String basic = Base64.getEncoder().encodeToString((id + ":" + secret).getBytes(StandardCharsets.UTF_8));
    HttpRequest request = HttpRequest.newBuilder(URI.create(base(config) + "/v1/oauth2/token")).timeout(Duration.ofSeconds(20))
      .header("Authorization", "Basic " + basic).header("Content-Type", "application/x-www-form-urlencoded")
      .POST(HttpRequest.BodyPublishers.ofString("grant_type=client_credentials")).build();
    Reply reply = send(request);
    JsonNode answer = parse(reply.body());
    String token = text(answer, "access_token");
    if (reply.status() / 100 != 2 || token == null) {
      throw new IllegalStateException("paypal refused the credentials (HTTP " + reply.status() + ")");
    }
    long seconds = answer.path("expires_in").asLong(300);
    tokens.put(key, new Token(token, System.currentTimeMillis() + seconds * 1000));
    return token;
  }

  private Reply send(HttpRequest request) {
    try {
      HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
      return new Reply(response.statusCode(), response.body() == null ? "" : response.body());
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new IllegalStateException("paypal request was interrupted", e);
    } catch (IOException e) {
      throw new IllegalStateException("paypal transport error", e);
    }
  }

  private JsonNode ok(Reply reply, String label) {
    if (reply.status() / 100 != 2) {
      // The body can name the buyer; only the status and PayPal's own debug id are logged.
      log.warn("PayPal {} failed: HTTP {} debug_id={}", label, reply.status(), text(parse(reply.body()), "debug_id"));
      throw new IllegalStateException("paypal " + label + " failed (HTTP " + reply.status() + ")");
    }
    return parse(reply.body());
  }

  // ------------------------------------------------------------------ helpers

  private JsonNode parse(String raw) {
    try {
      return objectMapper.readTree(raw == null || raw.isBlank() ? "{}" : raw);
    } catch (IOException e) {
      return objectMapper.createObjectNode();
    }
  }

  private static String text(JsonNode node, String field) {
    JsonNode value = node == null ? null : node.get(field);
    return value == null || value.isNull() || value.asText().isBlank() ? null : value.asText();
  }

  private static String requireSecret(String value, String label) {
    if (value == null || value.isBlank()) {
      throw new IllegalStateException(label + " is not configured");
    }
    return value;
  }

  /** Order and capture ids go into a URL path, so only PayPal's own id characters are let through. */
  private static String safeId(String id) {
    if (id == null || !id.matches("[A-Za-z0-9_-]{1,64}")) {
      throw new IllegalArgumentException("That is not a PayPal id");
    }
    return id;
  }

  private static String webAddress(String value, String label) {
    try {
      URI uri = URI.create(value == null ? "" : value);
      if (("https".equals(uri.getScheme()) || "http".equals(uri.getScheme())) && uri.getHost() != null) {
        return value;
      }
    } catch (IllegalArgumentException ignored) {
      // falls through to the error below
    }
    throw new IllegalArgumentException("PayPal needs " + label + " in the request metadata, as a web address");
  }

  private static String requestId(String key) {
    return key == null || key.isBlank() ? null : cut(key, MAX_REQUEST_ID);
  }

  private static String cut(String value, int max) {
    return value.length() <= max ? value : value.substring(0, max);
  }

  private static String sha256(String text) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new IllegalStateException("SHA-256 is not available", e);
    }
  }
}
