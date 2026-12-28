package dev.kolacek.moneytracker.history;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

record SnapshotRequest(
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin("0") @DecimalMax(MAX) BigDecimal total) {

    // Next to @Digits, which lets through exponents near the limit of int.
    static final String MAX = "999999999999.99";
}
