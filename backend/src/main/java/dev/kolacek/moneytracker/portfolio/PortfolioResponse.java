package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.rate.Currency;
import dev.kolacek.moneytracker.rate.Rate;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

record PortfolioResponse(
        @Schema(nullable = true, required = true) BigDecimal total,
        @NotNull List<TypeGroup> types,
        @NotNull List<KnownRate> rates) {

    @Schema(name = "PortfolioTypeResponse")
    record TypeGroup(
            @NotNull PortfolioType type,
            @Schema(nullable = true, required = true) BigDecimal total,
            @Schema(nullable = true, required = true) BigDecimal share,
            @NotNull List<Item> items) {}

    @Schema(name = "PortfolioItemResponse")
    record Item(
            @NotNull UUID id,
            @NotNull String name,
            @NotNull Currency currency,
            @NotNull BigDecimal amount,
            @Schema(nullable = true, required = true) String note,
            @NotNull BigDecimal quantity,
            @Schema(nullable = true, required = true) BigDecimal value,
            @Schema(nullable = true, required = true) BigDecimal averagePrice,
            @NotNull List<Bought> purchases) {}

    @Schema(name = "PurchaseResponse")
    record Bought(
            @NotNull UUID id, @NotNull LocalDate date, @NotNull BigDecimal czk, @NotNull BigDecimal quantity) {}

    @Schema(name = "RateResponse")
    record KnownRate(@NotNull Currency currency, @NotNull BigDecimal czk, @NotNull Instant validAt) {}

    static PortfolioResponse of(List<PortfolioItem> items, List<Rate> rates) {
        Map<Currency, BigDecimal> prices = rates.stream().collect(Collectors.toMap(Rate::getCurrency, Rate::getCzk));
        // An EnumMap keeps the order of the enum.
        Map<PortfolioType, List<Item>> byType = items.stream()
                .collect(Collectors.groupingBy(
                        PortfolioItem::getType,
                        () -> new EnumMap<>(PortfolioType.class),
                        Collectors.mapping(item -> item(item, prices), Collectors.toList())));
        BigDecimal total = total(byType.values().stream().flatMap(List::stream).toList());
        return new PortfolioResponse(
                total,
                byType.entrySet().stream()
                        .map(group -> group(group.getKey(), group.getValue(), total))
                        .toList(),
                rates.stream()
                        .map(rate -> new KnownRate(rate.getCurrency(), rate.getCzk(), rate.getValidAt()))
                        .toList());
    }

    private static TypeGroup group(PortfolioType type, List<Item> items, BigDecimal grandTotal) {
        BigDecimal total = total(items);
        return new TypeGroup(type, total, PortfolioLine.share(total, grandTotal), items);
    }

    private static BigDecimal total(List<Item> items) {
        return PortfolioLine.total(items.stream().map(Item::value).toList());
    }

    private static Item item(PortfolioItem item, Map<Currency, BigDecimal> prices) {
        PortfolioLine line = new PortfolioLine(
                item.getCurrency(),
                item.getAmount(),
                item.getPurchases().stream()
                        .map(purchase -> new PortfolioLine.Bought(purchase.getCzk(), purchase.getQuantity()))
                        .toList());
        return new Item(
                item.getId(),
                item.getName(),
                item.getCurrency(),
                item.getAmount(),
                item.getNote(),
                line.quantity(),
                line.value(prices),
                line.averagePrice(),
                item.getPurchases().stream()
                        .map(purchase -> new Bought(
                                purchase.getId(), purchase.getDate(), purchase.getCzk(), purchase.getQuantity()))
                        .toList());
    }
}
