package dev.kolacek.moneytracker;

import io.quarkus.security.Authenticated;
import io.smallrye.common.annotation.RunOnVirtualThread;
import jakarta.inject.Inject;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import org.eclipse.microprofile.jwt.JsonWebToken;

@Path("/api/me")
@Authenticated
@RunOnVirtualThread
class MeResource {

    @Inject
    JsonWebToken jwt;

    @GET
    public MeResponse me() {
        return new MeResponse(jwt.getSubject());
    }

    record MeResponse(@NotNull String userId) {}
}
