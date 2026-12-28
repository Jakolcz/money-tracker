package dev.kolacek.moneytracker.rate;

import io.quarkus.rest.client.reactive.ClientQueryParam;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import java.math.BigDecimal;
import java.time.Instant;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;

@RegisterRestClient(configKey = "coinmate")
interface CoinmateClient {

    @GET
    @Path("/api/ticker")
    @ClientQueryParam(name = "currencyPair", value = "BTC_CZK")
    Uni<Ticker> bitcoin();

    record Ticker(boolean error, String errorMessage, Data data) {

        /** {@code timestamp} is in seconds. */
        record Data(BigDecimal last, long timestamp) {}

        Quote bitcoin() {
            Quote.require(!error, "error " + errorMessage);
            return Quote.of(data.last(), 1, Instant.ofEpochSecond(data.timestamp()));
        }
    }
}
