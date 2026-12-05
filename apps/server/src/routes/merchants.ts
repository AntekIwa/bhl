// GET /api/merchants/directory — pre-loaded katalog kluczy publicznych terminali.
import type { FastifyInstance } from "fastify";
import { CA_PUBKEY_B64URL, type MerchantDirectoryResponse } from "@mtarcza/core";
import type { AppContext } from "../context.js";

export function registerMerchantRoutes(app: FastifyInstance, ctx: AppContext): void {
  app.get("/api/merchants/directory", async (): Promise<MerchantDirectoryResponse> => ({
    // Informacyjnie: klienci i tak używają klucza CA przypiętego w bundlu, nie tego z sieci.
    caPubkeyB64Url: CA_PUBKEY_B64URL,
    merchants: [...ctx.directory.values()],
  }));
}
