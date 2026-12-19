export type ProviderCheckoutRequest = {
  amount: number;
  currency: string;
  transactionId: string;
  purchaseOrderId: string;
  milestoneId?: string;
};

export type ProviderCheckoutSession = {
  provider: string;
  sessionId: string;
  checkoutUrl?: string;
  clientData?: Record<string, unknown>;
};

export type ProviderVerification = {
  provider: string;
  providerReference: string;
  paymentMethod?: string | null;
  capturedAt: Date;
};

export type ProviderRefund = {
  providerRefundId: string;
  status: "PROCESSED" | "PROCESSING" | "FAILED";
};

export interface PaymentProviderAdapter {
  readonly name: string;
  createCheckout(request: ProviderCheckoutRequest): Promise<ProviderCheckoutSession>;
  verifyPayment(input: Record<string, string>): Promise<ProviderVerification>;
  createRefund(input: {
    providerReference: string;
    amount: number;
    currency: string;
    transactionId: string;
    refundId: string;
  }): Promise<ProviderRefund>;
};

let activeProvider: PaymentProviderAdapter | null = null;

export function registerPaymentProvider(provider: PaymentProviderAdapter) {
  activeProvider = provider;
}

export function getActivePaymentProvider(): PaymentProviderAdapter | null {
  return activeProvider;
}
