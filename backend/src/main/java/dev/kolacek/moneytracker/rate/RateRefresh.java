package dev.kolacek.moneytracker.rate;

import io.quarkus.logging.Log;
import io.quarkus.scheduler.Scheduled;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import java.time.Duration;
import java.util.function.Supplier;
import org.eclipse.microprofile.config.inject.ConfigProperty;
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

    /**
     * The clients return a {@code Uni} only for this limit. The read timeout of a blocking call ends with the first byte
     * of the answer, so a source that keeps sending would never be cut off.
     */
    @ConfigProperty(name = "rate.timeout")
    Duration timeout;

    @Scheduled(every = "15m")
    void euro() {
        refresh(Currency.EUR, () -> cnb.daily().await().atMost(timeout).euro());
    }

    @Scheduled(every = "15m")
    void bitcoin() {
        refresh(Currency.BTC, () -> coinmate.bitcoin().await().atMost(timeout).bitcoin());
    }

    private void refresh(Currency currency, Supplier<Quote> source) {
        try {
            Quote quote = source.get();
            if (!rates.store(currency, quote)) {
                Log.warnf("%s rate of %s is older than the stored one, which stays", currency, quote.validAt());
            }
        } catch (RuntimeException e) {
            // For an answer that is not JSON, only the cause says so.
            Log.warnf("%s rate not refreshed, the last known one stays: %s, cause: %s", currency, e, e.getCause());
        }
    }
}
