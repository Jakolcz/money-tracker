package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.UserText;
import dev.kolacek.moneytracker.rate.Currency;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record PortfolioItemRequest(
        @NotNull PortfolioType type,
        @NotNull @Size(max = 100) @Pattern(regexp = UserText.NO_NUL) @Pattern(regexp = UserText.NOT_BLANK) String name,
        @NotNull Currency currency,
        @NotNull @Digits(integer = 10, fraction = 8) @DecimalMin("0") @DecimalMax(MAX) BigDecimal amount,
        @Schema(nullable = true) @Size(max = 500) @Pattern(regexp = UserText.NO_NUL) String note) {

    // Next to @Digits, which lets through exponents near the limit of int.
    static final String MAX = "9999999999.99999999";

    /** Amounts in CZK have two decimals at most. */
    boolean hasTooManyDecimals() {
        return currency == Currency.CZK && amount.stripTrailingZeros().scale() > 2;
    }
}
