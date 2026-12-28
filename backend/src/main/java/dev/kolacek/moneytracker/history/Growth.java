package dev.kolacek.moneytracker.history;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** From one total to a later one. The rules are in docs/ARCHITECTURE.md. */
record Growth(BigDecimal from, BigDecimal to) {

    BigDecimal gain() {
        return to.subtract(from);
    }

    /** Null when it started from nothing. */
    BigDecimal percent() {
        return from.signum() == 0 ? null : gain().scaleByPowerOfTen(2).divide(from, 2, RoundingMode.HALF_UP);
    }
}
