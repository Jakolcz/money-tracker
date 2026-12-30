package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.rate.RateRepository;
import io.quarkus.panache.common.Sort;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.Optional;
import java.util.stream.Collectors;

@ApplicationScoped
public class PortfolioService {

    @Inject
    PortfolioRepository items;

    @Inject
    RateRepository rates;

    /** The totals in CZK, the same as on the screen. Empty when the rate of a line is not known. */
    public Optional<PortfolioTotal> total(String ownerId) {
        PortfolioResponse portfolio = portfolio(ownerId);
        // When the total is known, so is that of every type.
        return Optional.ofNullable(portfolio.total())
                .map(total -> new PortfolioTotal(
                        total,
                        portfolio.types().stream()
                                .collect(Collectors.toMap(
                                        PortfolioResponse.TypeGroup::type, PortfolioResponse.TypeGroup::total))));
    }

    /**
     * The lock that every change of the portfolio takes. The history takes it too, so a snapshot waits for a change that
     * is being saved, and contains it. The stock ranges take it only to wait for each other.
     */
    public void lock(String ownerId) {
        items.lock(ownerId);
    }

    PortfolioResponse portfolio(String ownerId) {
        return PortfolioResponse.of(items.items(ownerId), rates.listAll(Sort.by("currency")));
    }
}
