package com.baalvion.payment.gateway.provider;

import com.baalvion.payment.gateway.exception.WebhookVerificationException;
import com.baalvion.payment.gateway.spi.GatewayChargeRequest;
import com.baalvion.payment.gateway.spi.GatewayChargeResponse;
import com.baalvion.payment.gateway.spi.GatewayStatus;
import com.baalvion.payment.gateway.spi.PaymentMethod;
import com.baalvion.payment.gateway.spi.ProviderConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Amount/currency rules and fail-closed webhook behaviour. No network: everything runs in mock mode. */
class PayPalGatewayTest {

  private PayPalGateway gateway;
  private ProviderConfig mockCfg;

  @BeforeEach
  void setUp() {
    gateway = new PayPalGateway(new ObjectMapper());
    mockCfg = new ProviderConfig("paypal", true, Map.of("clientId", "id", "clientSecret", "secret"), Map.of());
  }

  @Test
  void convertsMinorUnitsToPayPalMajorStrings() {
    assertThat(PayPalGateway.toMajor(new BigDecimal("1050"), "USD")).isEqualTo("10.50");
    assertThat(PayPalGateway.toMajor(new BigDecimal("5"), "EUR")).isEqualTo("0.05");
    assertThat(PayPalGateway.toMajor(new BigDecimal("1500"), "JPY")).isEqualTo("1500");
    assertThat(PayPalGateway.toMinor(new BigDecimal("10.50"), "USD")).isEqualByComparingTo("1050");
    assertThat(PayPalGateway.toMinor(new BigDecimal("1500"), "HUF")).isEqualByComparingTo("1500");
  }

  @Test
  void refusesFractionalMinorUnits() {
    assertThatThrownBy(() -> PayPalGateway.toMajor(new BigDecimal("10.5"), "JPY"))
      .isInstanceOf(ArithmeticException.class);
  }

  @Test
  void refusesCurrenciesPayPalCannotSettle() {
    assertThatThrownBy(() -> PayPalGateway.requireSupportedCurrency("INR"))
      .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("INR");
    assertThat(PayPalGateway.requireSupportedCurrency("gbp")).isEqualTo("GBP");
  }

  @Test
  void mockInitiateReturnsApprovalUrl() {
    GatewayChargeRequest req = new GatewayChargeRequest("paypal", new BigDecimal("2500"), "USD",
      PaymentMethod.CARD, "ORD-1", "idem-1", Map.of(), Map.of());
    GatewayChargeResponse res = gateway.initiate(req, mockCfg);
    assertThat(res.status()).isEqualTo(GatewayStatus.CREATED);
    assertThat(res.clientParams()).containsKey("approvalUrl");
  }

  @Test
  void webhookFailsClosedWithoutWebhookId() {
    assertThatThrownBy(() -> gateway.verifyAndParseWebhook("{}".getBytes(), Map.of(), mockCfg))
      .isInstanceOf(WebhookVerificationException.class);
  }

  @Test
  void webhookFailsClosedWithoutTransmissionHeaders() {
    ProviderConfig cfg = new ProviderConfig("paypal", false, Map.of("webhookId", "WH-1"), Map.of());
    assertThatThrownBy(() -> gateway.verifyAndParseWebhook("{}".getBytes(), Map.of(), cfg))
      .isInstanceOf(WebhookVerificationException.class);
  }
}
