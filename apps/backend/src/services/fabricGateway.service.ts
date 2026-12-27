import crypto from "crypto";
import type { Prisma } from "../../generated/prisma/client";

export interface FabricGatewayConfigStatus {
  enabled: boolean;
  configured: boolean;
  mode: "GATEWAY_CONFIGURED" | "DEFERRED_PENDING";
  channelName: string;
  chaincodeName: string;
  mspId: string | null;
  peerEndpoint: string | null;
  missingConfig: string[];
}

export interface LedgerSubmissionInput {
  idempotencyKey: string;
  functionName: string;
  payload: unknown;
  productId?: string | null;
  productTypeId?: string | null;
  batchId?: string | null;
  unitId?: string | null;
  eventId?: string | null;
}

/**
 * Inspects environment variables to determine whether a real Hyperledger Fabric Gateway
 * is configured. Never fabricates a confirmed Fabric transaction when unconfigured.
 */
export function getFabricGatewayStatus(): FabricGatewayConfigStatus {
  const enabled = process.env.FABRIC_ENABLED === "true";
  const channelName = process.env.FABRIC_CHANNEL_NAME || "mychannel";
  const chaincodeName = process.env.FABRIC_CHAINCODE_NAME || "tracechain";
  const mspId = process.env.FABRIC_MSP_ID || null;
  const peerEndpoint = process.env.FABRIC_PEER_ENDPOINT || null;

  const missingConfig: string[] = [];
  if (!enabled) missingConfig.push("FABRIC_ENABLED=true");
  if (!mspId) missingConfig.push("FABRIC_MSP_ID");
  if (!peerEndpoint) missingConfig.push("FABRIC_PEER_ENDPOINT");
  if (!process.env.FABRIC_CERT_PATH) missingConfig.push("FABRIC_CERT_PATH");
  if (!process.env.FABRIC_KEY_PATH) missingConfig.push("FABRIC_KEY_PATH");
  if (!process.env.FABRIC_TLS_CERT_PATH) missingConfig.push("FABRIC_TLS_CERT_PATH");

  const configured = enabled && missingConfig.length <= 0;

  return {
    enabled,
    configured,
    mode: configured ? "GATEWAY_CONFIGURED" : "DEFERRED_PENDING",
    channelName,
    chaincodeName,
    mspId,
    peerEndpoint,
    missingConfig,
  };
}

export function hashLedgerPayload(payload: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(payload ?? {})).digest("hex");
}

/**
 * Records a BlockchainTransaction row in PostgreSQL with an idempotency key so retries
 * never duplicate ledger submissions. When Fabric Gateway is not configured, records
 * status=PENDING honestly rather than faking a CONFIRMED Fabric txId.
 */
export async function recordPendingLedgerSubmission(
  tx: Prisma.TransactionClient,
  input: LedgerSubmissionInput
) {
  const existing = await tx.blockchainTransaction.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) {
    return existing;
  }

  const gw = getFabricGatewayStatus();
  const payloadHash = hashLedgerPayload({
    fn: input.functionName,
    args: input.payload,
  });

  return tx.blockchainTransaction.create({
    data: {
      productId: input.productId || null,
      productTypeId: input.productTypeId || null,
      batchId: input.batchId || null,
      unitId: input.unitId || null,
      eventId: input.eventId || null,
      idempotencyKey: input.idempotencyKey,
      smartContractId: `${gw.channelName}/${gw.chaincodeName}:${input.functionName}`,
      payloadHash,
      status: "PENDING",
      txId: null,
      blockHash: null,
      errorMessage: gw.configured
        ? "Awaiting asynchronous Fabric Gateway submission worker"
        : `Fabric Gateway not configured (${gw.missingConfig.join(", ")}); queued as PENDING`,
    },
  });
}
