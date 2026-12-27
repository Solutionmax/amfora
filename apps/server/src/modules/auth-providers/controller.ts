import { Prisma } from "@prisma/client";
import { FastifyReply, FastifyRequest } from "fastify";
import { ZodError } from "zod";

import { errorText } from "../../shared/error-text";
import { issueSession, newSecret, SessionClaims } from "../auth/session";
import { ConfigService } from "../config/service";
import { UpdateAuthProviderSchema } from "./dto";
import { authBaseUrl, AuthProvidersService } from "./service";
import {
  AuthorizeRequest,
  CallbackRequest,
  CreateProviderRequest,
  DeleteProviderRequest,
  RequestContext,
  UpdateProviderRequest,
  UpdateProvidersOrderRequest,
} from "./types";

const COOKIE_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

const OFFICIAL_PROVIDER_ALLOWED_FIELDS = [
  "issuerUrl",
  "clientId",
  "clientSecret",
  "enabled",
  "autoRegister",
  "adminEmailDomains",
  "icon",
];

const ERROR_MESSAGES = {
  ENDPOINTS_INCOMPLETE:
    "When using manual endpoints, all three endpoints (authorization, token, userInfo) are required",
  MISSING_CONFIG: "Either provide issuerUrl for automatic discovery OR all three custom endpoints",
  PROVIDER_NOT_FOUND: "Provider not found",
  INVALID_URL: "Invalid Provider URL format",
  INVALID_DATA: "Invalid data provided",
  OFFICIAL_CANNOT_DELETE: "Official providers cannot be deleted",
  INVALID_PROVIDERS_ARRAY: "Invalid providers array",
  AUTHORIZATION_FAILED: "Authorization failed",
} as const;

/** Why a sign in through a provider failed, as a code the sign in page has a text for. */
function callbackErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("registration via")) return "registration_disabled";
  if (message.includes("not found or disabled")) return "provider_disabled";
  if (message.includes("expired state")) return "state_expired";
  if (message.includes("Account is inactive")) return "account_inactive";
  if (message.includes("already exists")) return "email_in_use";
  if (message.includes("No email") || message.includes("verified email")) return "no_email";
  return "auth_failed";
}

export class AuthProvidersController {
  private authProvidersService: AuthProvidersService;
  private configService: ConfigService;

  constructor() {
    this.authProvidersService = new AuthProvidersService();
    this.configService = new ConfigService();
  }

  private buildRequestContext(request: FastifyRequest): RequestContext {
    const url = new URL(authBaseUrl());
    return { protocol: url.protocol.slice(0, -1), host: url.host, headers: request.headers };
  }

  private buildBaseUrl(_requestContext: RequestContext): string {
    return authBaseUrl();
  }

  private sendSuccessResponse(reply: FastifyReply, data?: any, message?: string) {
    return reply.send({
      success: true,
      ...(data && { data }),
      ...(message && { message }),
    });
  }

  private sendErrorResponse(reply: FastifyReply, status: number, error: string) {
    return reply.status(status).send({
      success: false,
      error,
    });
  }

  private async handleControllerError(reply: FastifyReply, error: unknown, defaultMessage: string) {
    console.error(`Controller error: ${defaultMessage}`, error);

    if (error instanceof Error && error.message.includes("Either provide issuerUrl")) {
      return this.sendErrorResponse(reply, 400, error.message);
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      return this.sendErrorResponse(reply, 400, errorText(error));
    }

    return this.sendErrorResponse(reply, 500, defaultMessage);
  }

  private validateCustomEndpoints(data: any): string | null {
    const hasAnyCustomEndpoint = !!(data.authorizationEndpoint || data.tokenEndpoint || data.userInfoEndpoint);
    const hasAllCustomEndpoints = !!(data.authorizationEndpoint && data.tokenEndpoint && data.userInfoEndpoint);

    if (hasAnyCustomEndpoint && !hasAllCustomEndpoints) {
      return ERROR_MESSAGES.ENDPOINTS_INCOMPLETE;
    }

    if (!data.issuerUrl && !hasAllCustomEndpoints) {
      return ERROR_MESSAGES.MISSING_CONFIG;
    }

    return null;
  }

  private validateIssuerUrl(issuerUrl: string): boolean {
    try {
      new URL(issuerUrl);
      return true;
    } catch {
      return false;
    }
  }

  private sanitizeOfficialProviderData(data: any): any {
    const sanitizedData: any = {};

    for (const field of OFFICIAL_PROVIDER_ALLOWED_FIELDS) {
      if (data[field] !== undefined && !(field === "clientSecret" && data[field] === "")) {
        sanitizedData[field] = data[field];
      }
    }

    return sanitizedData;
  }

  private setAuthCookie(reply: FastifyReply, token: string, isSecure: boolean) {
    reply.setCookie("token", token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: "lax",
      maxAge: COOKIE_MAX_AGE,
      path: "/",
    });
  }

  async getProviders(request: FastifyRequest, reply: FastifyReply) {
    try {
      const requestContext = this.buildRequestContext(request);
      const providers = await this.authProvidersService.getEnabledProviders(requestContext);

      return this.sendSuccessResponse(reply, providers);
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to get auth providers");
    }
  }

  async getAllProviders(request: FastifyRequest, reply: FastifyReply) {
    if (reply.sent) return;

    try {
      const providers = await this.authProvidersService.getAllProviders();
      return this.sendSuccessResponse(reply, providers);
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to get providers");
    }
  }

  async createProvider(request: FastifyRequest<CreateProviderRequest>, reply: FastifyReply) {
    if (reply.sent) return;

    try {
      const data = request.body;

      const validationError = this.validateCustomEndpoints(data);
      if (validationError) {
        return this.sendErrorResponse(reply, 400, validationError);
      }

      const provider = await this.authProvidersService.createProvider(data);
      return this.sendSuccessResponse(reply, provider);
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to create provider");
    }
  }

  async updateProvider(request: FastifyRequest<UpdateProviderRequest>, reply: FastifyReply) {
    if (reply.sent) return;

    try {
      const { id } = request.params;
      const data = request.body as any;

      const existingProvider = await this.authProvidersService.getProviderById(id);
      if (!existingProvider) {
        return this.sendErrorResponse(reply, 404, ERROR_MESSAGES.PROVIDER_NOT_FOUND);
      }

      if (data.enabled === false && existingProvider.enabled === true) {
        const canDisable = await this.configService.validateAllProvidersDisable();
        if (!canDisable) {
          return this.sendErrorResponse(
            reply,
            400,
            "Cannot disable the last authentication provider when password authentication is disabled"
          );
        }
      }

      const isOfficial = this.authProvidersService.isOfficialProvider(existingProvider.name);

      if (isOfficial) {
        return this.updateOfficialProvider(reply, id, data);
      }

      return this.updateCustomProvider(reply, id, data);
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to update provider");
    }
  }

  private async updateOfficialProvider(reply: FastifyReply, id: string, data: any) {
    const sanitizedData = this.sanitizeOfficialProviderData(data);

    if (sanitizedData.issuerUrl && typeof sanitizedData.issuerUrl === "string") {
      if (!this.validateIssuerUrl(sanitizedData.issuerUrl)) {
        return this.sendErrorResponse(reply, 400, ERROR_MESSAGES.INVALID_URL);
      }
    }

    const provider = await this.authProvidersService.updateProvider(id, sanitizedData);
    return this.sendSuccessResponse(reply, provider);
  }

  private async updateCustomProvider(reply: FastifyReply, id: string, data: any) {
    try {
      const validatedData = UpdateAuthProviderSchema.parse(data);
      const provider = await this.authProvidersService.updateProvider(id, validatedData);
      return this.sendSuccessResponse(reply, provider);
    } catch (validationError) {
      // Only which fields: the values hold the client secret.
      const reason =
        validationError instanceof ZodError
          ? validationError.issues.map((issue) => issue.path.join(".")).join(", ")
          : (validationError as Error)?.name;
      console.error("Custom provider refused:", reason);
      return this.sendErrorResponse(reply, 400, ERROR_MESSAGES.INVALID_DATA);
    }
  }

  async updateProvidersOrder(request: FastifyRequest<UpdateProvidersOrderRequest>, reply: FastifyReply) {
    if (reply.sent) return;

    try {
      const { providers } = request.body;

      if (!Array.isArray(providers)) {
        return this.sendErrorResponse(reply, 400, ERROR_MESSAGES.INVALID_PROVIDERS_ARRAY);
      }

      await this.authProvidersService.updateProvidersOrder(providers);
      return this.sendSuccessResponse(reply, undefined, "Providers order updated successfully");
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to update providers order");
    }
  }

  async deleteProvider(request: FastifyRequest<DeleteProviderRequest>, reply: FastifyReply) {
    if (reply.sent) return;

    try {
      const { id } = request.params;

      const provider = await this.authProvidersService.getProviderById(id);
      if (!provider) {
        return this.sendErrorResponse(reply, 404, ERROR_MESSAGES.PROVIDER_NOT_FOUND);
      }

      const isOfficial = this.authProvidersService.isOfficialProvider(provider.name);
      if (isOfficial) {
        return this.sendErrorResponse(reply, 400, ERROR_MESSAGES.OFFICIAL_CANNOT_DELETE);
      }

      if (provider.enabled) {
        const canDisable = await this.configService.validateAllProvidersDisable();
        if (!canDisable) {
          return this.sendErrorResponse(
            reply,
            400,
            "Cannot delete the last authentication provider when password authentication is disabled"
          );
        }
      }

      await this.authProvidersService.deleteProvider(id);
      return this.sendSuccessResponse(reply, undefined, "Provider deleted successfully");
    } catch (error) {
      return this.handleControllerError(reply, error, "Failed to delete provider");
    }
  }

  async authorize(request: FastifyRequest<AuthorizeRequest>, reply: FastifyReply) {
    try {
      const { provider: providerName } = request.params;
      const { state, redirect_uri, reauthenticate } = request.query;
      const binding = newSecret();
      let claims: SessionClaims | undefined;
      if (reauthenticate === "true") {
        await request.jwtVerify();
        claims = request.user as SessionClaims;
      }

      const requestContext = this.buildRequestContext(request);
      const authUrl = await this.authProvidersService.getAuthorizationUrl(
        providerName,
        state,
        redirect_uri,
        requestContext,
        binding,
        claims
      );
      reply.setCookie("oauth-binding", binding, {
        httpOnly: true,
        sameSite: "lax",
        secure: new URL(authBaseUrl()).protocol === "https:",
        path: "/",
        maxAge: 600,
      });
      return reply.redirect(authUrl);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : ERROR_MESSAGES.AUTHORIZATION_FAILED;
      return this.sendErrorResponse(reply, 400, errorMessage);
    }
  }

  async callback(request: FastifyRequest<CallbackRequest>, reply: FastifyReply) {
    try {
      const { provider: providerName } = request.params;
      const { code, state, error } = request.query;

      const requestContext = this.buildRequestContext(request);
      const baseUrl = this.buildBaseUrl(requestContext);

      if (error) {
        return this.backToLogin(reply, "oauth_error");
      }

      if (!code || !state) {
        return this.backToLogin(reply, "auth_failed");
      }

      let currentSession: SessionClaims | undefined;
      try {
        await request.jwtVerify();
        currentSession = request.user as SessionClaims;
      } catch {
        /* Normal sign in needs no existing session. */
      }
      const result = await this.authProvidersService.handleCallback(
        providerName,
        code,
        state,
        requestContext,
        request.cookies["oauth-binding"],
        currentSession
      );

      reply.clearCookie("oauth-binding", { path: "/" });
      if ("credentialProof" in result) {
        reply.setCookie("credential-proof", result.credentialProof!, {
          httpOnly: true,
          sameSite: "strict",
          secure: new URL(authBaseUrl()).protocol === "https:",
          path: "/",
          maxAge: 300,
        });
      } else {
        const jwt = await issueSession(request, result.user.id, result.user.sessionVersion, true);
        this.setAuthCookie(reply, jwt, new URL(authBaseUrl()).protocol === "https:");
      }

      const redirectUrl = result.redirectUrl || "/dashboard";
      const fullRedirectUrl = redirectUrl.startsWith("http") ? redirectUrl : `${baseUrl}${redirectUrl}`;

      return reply.redirect(fullRedirectUrl);
    } catch (error) {
      return this.handleCallbackError(request, reply, error);
    }
  }

  private handleCallbackError(request: FastifyRequest<CallbackRequest>, reply: FastifyReply, error: unknown) {
    // Log error for debugging
    console.error("Auth callback error for provider:", request.params.provider, error);
    return this.backToLogin(reply, callbackErrorCode(error));
  }

  /** The sign in page has its own text for each code; no text ever travels in the address. */
  private backToLogin(reply: FastifyReply, code: string) {
    return reply.redirect(`${authBaseUrl()}/login?error=${code}`);
  }
}
