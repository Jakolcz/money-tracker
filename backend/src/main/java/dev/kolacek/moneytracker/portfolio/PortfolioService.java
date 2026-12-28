package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.rate.RateRepository;
import io.quarkus.panache.common.Sort;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.math.BigDecimal;
import java.util.Optional;

@ApplicationScoped
public class PortfolioService {

    @Inject
    PortfolioRepository items;

    @Inject
    RateRepository rates;

    /** The total in CZK, the same as on the screen. Empty when the rate of a line is not known. */
    public Optional<BigDecimal> total(String ownerId) {
        return Optional.ofNullable(portfolio(ownerId).total());
    }

    PortfolioResponse portfolio(String ownerId) {
        return PortfolioResponse.of(items.items(ownerId), rates.listAll(Sort.by("currency")));
    }
}
