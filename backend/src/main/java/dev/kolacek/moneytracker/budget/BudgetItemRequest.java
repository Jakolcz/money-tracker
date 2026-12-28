package dev.kolacek.moneytracker.budget;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record BudgetItemRequest(
        @NotBlank @Size(max = 100) String name,
        @NotNull @Digits(integer = 12, fraction = 2) BigDecimal amount,
        @NotNull Boolean weekly,
        @NotNull Boolean paid,
        @Schema(nullable = true) @Size(max = 500) String note) {}
