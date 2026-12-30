package dev.kolacek.moneytracker.stock;

import dev.kolacek.moneytracker.portfolio.PortfolioService;
import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.BadRequestException;
import jakarta.ws.rs.ClientErrorException;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.NotFoundException;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponseSchema;
import org.jboss.resteasy.reactive.ResponseStatus;

/** Every change takes the lock of the portfolio first, see {@link PortfolioService#lock}. */
@Path("/api/stock-ranges")
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
@RunOnVirtualThread
@Transactional
class StockRangeResource {

    @Inject
    JsonWebToken jwt;

    @Inject
    StockRangeRepository stocks;

    @Inject
    PortfolioService portfolio;

    @Inject
    Clock clock;

    @GET
    public StockRangesResponse get() {
        return StockRangesResponse.of(stocks.stocks(jwt.getSubject()));
    }

    @POST
    @ResponseStatus(201)
    @APIResponseSchema(value = StockRangesResponse.class, responseCode = "201")
    public StockRangesResponse add(@NotNull @Valid StockRangeRequest request) {
        check(request);
        portfolio.lock(jwt.getSubject());
        StockRange stock = new StockRange();
        stock.setOwnerId(jwt.getSubject());
        return save(stock, request);
    }

    @PUT
    @Path("/{id}")
    public StockRangesResponse update(UUID id, @NotNull @Valid StockRangeRequest request) {
        check(request);
        portfolio.lock(jwt.getSubject());
        return save(stocks.stock(jwt.getSubject(), id).orElseThrow(NotFoundException::new), request);
    }

    @DELETE
    @Path("/{id}")
    public StockRangesResponse delete(UUID id) {
        portfolio.lock(jwt.getSubject());
        if (!stocks.deleteStock(jwt.getSubject(), id)) {
            throw new NotFoundException();
        }
        return get();
    }

    private void check(StockRangeRequest request) {
        LocalDate today = LocalDate.now(clock.withZone(ZoneId.of("Europe/Prague")));
        // Postgres has no year 0, and no dates at all long before it.
        if (!request.limitsGoDown() || request.date().isAfter(today) || request.date().getYear() < 1) {
            throw new BadRequestException();
        }
    }

    private StockRangesResponse save(StockRange stock, StockRangeRequest request) {
        if (stocks.stock(jwt.getSubject(), request.ticker())
                .filter(other -> other != stock)
                .isPresent()) {
            throw new ClientErrorException(Response.Status.CONFLICT);
        }
        stock.apply(request);
        stocks.persist(stock);
        return get();
    }
}
