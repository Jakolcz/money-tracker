package dev.kolacek.moneytracker.budget;

import dev.kolacek.moneytracker.UserText;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record BudgetItemRequest(
        @NotNull @Size(max = 100) @Pattern(regexp = UserText.NO_NUL) @Pattern(regexp = UserText.NOT_BLANK) String name,
        @NotNull @Digits(integer = 12, fraction = 2) @DecimalMin(BudgetRequest.MIN) @DecimalMax(BudgetRequest.MAX)
                BigDecimal amount,
        @NotNull Boolean weekly,
        @NotNull Boolean paid,
        @Schema(nullable = true) @Size(max = 500) @Pattern(regexp = UserText.NO_NUL) String note) {}
