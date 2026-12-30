package dev.kolacek.moneytracker.stock;

import java.math.BigDecimal;

/** The range in which a price is. The rules are in docs/ARCHITECTURE.md. */
enum Assessment {
    EXPENSIVE,
    REASONABLE,
    ATTRACTIVE,
    VERY_ATTRACTIVE,
    INVESTIGATE;

    /** Null when the price is not known. */
    static Assessment of(StockRange stock) {
        BigDecimal price = stock.getPrice();
        if (price == null) {
            return null;
        }
        if (price.compareTo(stock.getExpensiveAbove()) > 0) {
            return EXPENSIVE;
        }
        if (price.compareTo(stock.getReasonableFrom()) >= 0) {
            return REASONABLE;
        }
        if (price.compareTo(stock.getAttractiveFrom()) >= 0) {
            return ATTRACTIVE;
        }
        return price.compareTo(stock.getVeryAttractiveFrom()) >= 0 ? VERY_ATTRACTIVE : INVESTIGATE;
    }
}
