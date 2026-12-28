package dev.kolacek.moneytracker.budget;

import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.persistence.LockModeType;
import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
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
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.jwt.JsonWebToken;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponseSchema;
import org.jboss.resteasy.reactive.ResponseStatus;

@Path("/api")
@Produces(MediaType.APPLICATION_JSON)
@Authenticated
@RunOnVirtualThread
@Transactional
class BudgetResource {

    @Inject
    JsonWebToken jwt;

    @Inject
    BudgetRepository budgets;

    @GET
    @Path("/budgets")
    public List<String> months() {
        return budgets.months(jwt.getSubject()).stream()
                .map(budget -> BudgetKey.of(budget.getMonth()))
                .toList();
    }

    @GET
    @Path("/budgets/{key}")
    public BudgetResponse get(@Pattern(regexp = BudgetKey.ANY) String key) {
        return BudgetResponse.of(find(key, LockModeType.NONE));
    }

    @POST
    @Path("/budgets/{key}")
    @ResponseStatus(201)
    @APIResponseSchema(value = BudgetResponse.class, responseCode = "201")
    public BudgetResponse createMonth(@Pattern(regexp = BudgetKey.MONTH) String key) {
        String ownerId = jwt.getSubject();
        LocalDate month = BudgetKey.toMonth(key);
        Budget template = budgets.template(ownerId, LockModeType.NONE);
        if (!budgets.createMonth(ownerId, month, template.getWeeks())) {
            throw new ClientErrorException(Response.Status.CONFLICT);
        }
        Budget budget = find(key, LockModeType.NONE);
        for (BudgetItem item : template.getItems()) {
            budget.addItem(new BudgetItemRequest(
                    item.getName(), item.getAmount(), item.isWeekly(), false, item.getNote()));
        }
        return saved(budget);
    }

    @PUT
    @Path("/budgets/{key}")
    public BudgetResponse update(@Pattern(regexp = BudgetKey.ANY) String key, @NotNull @Valid BudgetRequest request) {
        Budget budget = find(key, LockModeType.PESSIMISTIC_WRITE);
        require(request.weeksLeft() <= request.weeks());
        if (budget.isTemplate()) {
            require(request.weeksLeft().equals(request.weeks()) && request.balance() == null);
        }
        budget.setWeeks(request.weeks());
        budget.setWeeksLeft(request.weeksLeft());
        budget.setBalance(request.balance());
        return saved(budget);
    }

    @POST
    @Path("/budgets/{key}/items")
    @ResponseStatus(201)
    @APIResponseSchema(value = BudgetResponse.class, responseCode = "201")
    public BudgetResponse addItem(
            @Pattern(regexp = BudgetKey.ANY) String key, @NotNull @Valid BudgetItemRequest request) {
        Budget budget = find(key, LockModeType.PESSIMISTIC_WRITE);
        require(!budget.isTemplate() || !request.paid());
        budget.addItem(request);
        return saved(budget);
    }

    @PUT
    @Path("/budget-items/{id}")
    public BudgetResponse updateItem(UUID id, @NotNull @Valid BudgetItemRequest request) {
        BudgetItem item = findItem(id);
        require(!item.getBudget().isTemplate() || !request.paid());
        item.apply(request);
        return saved(item.getBudget());
    }

    @DELETE
    @Path("/budget-items/{id}")
    public BudgetResponse deleteItem(UUID id) {
        BudgetItem item = findItem(id);
        Budget budget = item.getBudget();
        budget.getItems().remove(item);
        return saved(budget);
    }

    private Budget find(String key, LockModeType lock) {
        LocalDate month = BudgetKey.toMonth(key);
        return month == null
                ? budgets.template(jwt.getSubject(), lock)
                : budgets.month(jwt.getSubject(), month, lock).orElseThrow(NotFoundException::new);
    }

    private BudgetItem findItem(UUID id) {
        return budgets.itemForChange(jwt.getSubject(), id).orElseThrow(NotFoundException::new);
    }

    /** New lines get their id when they are written. */
    private BudgetResponse saved(Budget budget) {
        budgets.flush();
        return BudgetResponse.of(budget);
    }

    private static void require(boolean valid) {
        if (!valid) {
            throw new BadRequestException();
        }
    }
}
