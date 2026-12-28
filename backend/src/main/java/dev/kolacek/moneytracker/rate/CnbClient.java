package dev.kolacek.moneytracker.rate;

import io.quarkus.rest.client.reactive.ClientQueryParam;
import io.smallrye.mutiny.Uni;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.eclipse.microprofile.rest.client.inject.RegisterRestClient;

/** The Czech National Bank. It publishes once per working day, so over holidays the rate is several days old. */
@RegisterRestClient(configKey = "cnb")
interface CnbClient {

    @GET
    @Path("/cnbapi/exrates/daily")
    @ClientQueryParam(name = "lang", value = "EN")
    Uni<Daily> daily();

    record Daily(List<Line> rates) {

        /** {@code rate} is the price of {@code amount} units. */
        record Line(String currencyCode, BigDecimal rate, int amount, LocalDate validFor) {}

        Quote euro() {
            Line euro = rates.stream()
                    .filter(line -> "EUR".equals(line.currencyCode()))
                    .findFirst()
                    .orElseThrow(() -> new IllegalArgumentException("no EUR"));
            return Quote.of(
                    euro.rate(),
                    euro.amount(),
                    euro.validFor().atStartOfDay(ZoneId.of("Europe/Prague")).toInstant());
        }
    }
}
