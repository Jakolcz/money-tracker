package dev.kolacek.moneytracker.portfolio;

import dev.kolacek.moneytracker.rate.Currency;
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
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponseSchema;
import org.jboss.resteasy.reactive.ResponseStatus;

/** Every change locks the portfolio first, see {@link PortfolioRepository#lock}. */
@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
@RunOnVirtualThread
@Transactional
class PortfolioResource {

    @Inject
    JsonWebToken jwt;

    @Inject
    PortfolioRepository items;

    @Inject
    PortfolioService service;

    @GET
    @Path("/portfolio")
    public PortfolioResponse get() {
        return service.portfolio(jwt.getSubject());
    }

    @POST
    @Path("/portfolio/items")
    @ResponseStatus(201)
    @APIResponseSchema(value = PortfolioResponse.class, responseCode = "201")
    public PortfolioResponse addItem(@NotNull @Valid PortfolioItemRequest request) {
        require(!request.hasTooManyDecimals());
        items.lock(jwt.getSubject());
        PortfolioItem item = new PortfolioItem();
        item.setOwnerId(jwt.getSubject());
        item.apply(request);
        items.persist(item);
        return get();
    }

    @PUT
    @Path("/portfolio/items/{id}")
    public PortfolioResponse updateItem(UUID id, @NotNull @Valid PortfolioItemRequest request) {
        require(!request.hasTooManyDecimals());
        items.lock(jwt.getSubject());
        PortfolioItem item = find(id);
        if (item.getCurrency() != request.currency() && !item.getPurchases().isEmpty()) {
            throw new ClientErrorException(Response.Status.CONFLICT);
        }
        item.apply(request);
        return get();
    }

    @DELETE
    @Path("/portfolio/items/{id}")
    public PortfolioResponse deleteItem(UUID id) {
        items.lock(jwt.getSubject());
        return afterDelete(items.deleteItem(jwt.getSubject(), id));
    }

    @POST
    @Path("/portfolio/items/{id}/purchases")
    @ResponseStatus(201)
    @APIResponseSchema(value = PortfolioResponse.class, responseCode = "201")
    public PortfolioResponse addPurchase(UUID id, @NotNull @Valid PurchaseRequest request) {
        LocalDate today = LocalDate.now(ZoneId.of("Europe/Prague"));
        // Postgres has no year 0, and no dates at all long before it.
        require(!request.date().isAfter(today) && request.date().getYear() > 0);
        items.lock(jwt.getSubject());
        PortfolioItem item = find(id);
        if (item.getCurrency() == Currency.CZK) {
            throw new ClientErrorException(Response.Status.CONFLICT);
        }
        Purchase purchase = new Purchase();
        purchase.setPortfolioItem(item);
        purchase.setDate(request.date());
        purchase.setCzk(request.czk());
        purchase.setQuantity(request.quantity());
        items.getEntityManager().persist(purchase);
        return get();
    }

    @DELETE
    @Path("/purchases/{id}")
    public PortfolioResponse deletePurchase(UUID id) {
        items.lock(jwt.getSubject());
        return afterDelete(items.deletePurchase(jwt.getSubject(), id));
    }

    private PortfolioItem find(UUID id) {
        return items.item(jwt.getSubject(), id).orElseThrow(NotFoundException::new);
    }

    private PortfolioResponse afterDelete(boolean deleted) {
        if (!deleted) {
            throw new NotFoundException();
        }
        return get();
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new BadRequestException();
        }
    }
}
