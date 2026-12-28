package dev.kolacek.moneytracker.budget;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record BudgetRequest(
        @NotNull @Min(0) @Max(6) Short weeks,
        @NotNull @Min(0) Short weeksLeft,
        @Schema(nullable = true) @Digits(integer = 12, fraction = 2) BigDecimal balance) {}
