
import WebSocket from "ws";

class BinanceMarketDataAdapter {
  constructor({ isTestnet = true } = {}) {
    this.isTestnet = isTestnet;
    this.socket = null;
    this.symbol = null;
  }

  connect(symbol, onPrice, onError) {
    if (this.socket) {
      throw new Error("WebSocket is already connected");
    }

    if (!symbol || typeof onPrice !== "function") {
      throw new Error("Symbol and price callback are required");
    }

    this.symbol = symbol.toLowerCase();

    const baseUrl = this.isTestnet
      ? "wss://stream.testnet.binance.vision/ws"
      : "wss://stream.binance.com:9443/ws";

    const streamUrl = `${baseUrl}/${this.symbol}@trade`;

    return new Promise((resolve, reject) => {
      const socket = new WebSocket(streamUrl);

      this.socket = socket;

      let connected = false;

      socket.on("open", () => {
        connected = true;
        resolve(true);
      });

      socket.on("message", (message) => {
        try {
          const trade = JSON.parse(message.toString());

          if (trade.e !== "trade") {
            return;
          }

          console.log(
            `Live Market Price: ${trade.s} = ${trade.p}`
          );

          onPrice({
            symbol: trade.s,
            price: Number(trade.p),
            quantity: Number(trade.q),
            eventTime: trade.T,
            tradeId: trade.t,
          });
        } catch (error) {
          onError?.(error);
        }
      });

      socket.on("error", (error) => {
        onError?.(error);

        if (!connected) {
          this.socket = null;
          reject(error);
        }
      });

      socket.on("close", () => {
        this.socket = null;
      });
    });
  }

  disconnect() {
    if (!this.socket) {
      return;
    }

    this.socket.close();
    this.socket = null;
  }
}

export default BinanceMarketDataAdapter;
