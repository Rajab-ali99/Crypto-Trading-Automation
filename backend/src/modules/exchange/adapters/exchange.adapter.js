

class ExchangeAdapter {
  async validateCredentials() {
    throw new Error("validateCredentials() must be implemented");
  }

  async getAccountInfo() {
    throw new Error("getAccountInfo() must be implemented");
  }

  async getBalances() {
    throw new Error("getBalances() must be implemented");
  }

  async getSymbols() {
    throw new Error("getSymbols() must be implemented");
  }


  // Order execution methods

  async placeOrder(orderParams) {
    throw new Error("placeOrder() must be implemented");
  }

  async getOrder(orderParams) {
    throw new Error("getOrder() must be implemented");
  }

  async cancelOrder(orderParams) {
    throw new Error("cancelOrder() must be implemented");
  }

  async getOpenOrders(orderParams = {}) {
    throw new Error("getOpenOrders() must be implemented");
  }

  async getSymbolInfo(symbol) {
    throw new Error("getSymbolInfo() must be implemented");
  }

  async placeOcoOrder(orderParams) {
    throw new Error("placeOcoOrder() must be implemented");
  }

  async getOcoOrder(orderParams) {
    throw new Error("getOcoOrder() must be implemented");
  }

  async cancelOcoOrder(orderParams) {
    throw new Error("cancelOcoOrder() must be implemented");
  }

  async getTickerPrice(symbol) {
    throw new Error("getTickerPrice() must be implemented");
}
}

export default ExchangeAdapter;
