package dev.kolacek.moneytracker.rate;

import io.quarkus.logging.Log;
import io.quarkus.scheduler.Scheduled;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.util.function.Supplier;
import org.eclipse.microprofile.rest.client.inject.RestClient;

/** Each source has its own job, so a slow or broken one does not hold up the other. They first run right after boot. */
@ApplicationScoped
@RunOnVirtualThread
class RateRefresh {

    @RestClient
    CnbClient cnb;

    @RestClient
    CoinmateClient coinmate;

    @Inject
    RateRepository rates;

    @Scheduled(every = "1h")
    void euro() {
        refresh(Currency.EUR, () -> cnb.daily().euro());
    }

    @Scheduled(every = "1h")
    void bitcoin() {
        refresh(Currency.BTC, () -> coinmate.bitcoin().bitcoin());
    }

    private void refresh(Currency currency, Supplier<Quote> source) {
        try {
            rates.store(currency, source.get());
        } catch (RuntimeException e) {
            Log.warnf("%s rate not refreshed, the last known one stays: %s", currency, e);
        }
    }
}
