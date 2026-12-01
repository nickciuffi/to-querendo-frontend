import { apiFetch } from "@/services/http-client"
import { isLatitudeValid, isLongitudeValid } from "@/lib/coordinates"
import type { BuyerWithIntentions, PurchaseIntention } from "@/lib/types"

interface ApiEnvelope<T> {
  response: T
  messages: string[]
}

export interface CreatePurchaseIntentionPayload {
  idProdutoBase: string
  descricaoLocal: string
  observacoes?: string
  urlFotoLocal?: string
}

export async function createPurchaseIntention(
    payload: CreatePurchaseIntentionPayload
  ):
  Promise<void> {
    await apiFetch<ApiEnvelope<unknown>>("/intencao-compra", {
      method: "POST",
      body: payload,
    })
  }

export interface IntencaoCompraResponse {
  id: number
  idUsuario: number
  idProdutoBase: number
  nomeProdutoBase: string
  descricaoLocal: string
  observacoes?: string | null
  urlFotoLocal?: string | null
  tsCriacaoIntencao: string
}

function mapIntencaoCompra(body: IntencaoCompraResponse): PurchaseIntention {
  return {
    id: body.id,
    baseProductId: body.idProdutoBase,
    baseProductName: body.nomeProdutoBase,
    locationDescription: body.descricaoLocal,
    observations: body.observacoes ?? "",
    photoUrl: body.urlFotoLocal || null,
    createdAt: body.tsCriacaoIntencao,
  }
}

interface BanhistaIntencaoResponse {
  idUsuario: number
  nomeUsuario: string
  urlFotoPerfil?: string | null
  /** Última localização salva do banhista. Ausente/nula se ele ainda não enviou nenhuma. */
  latitude?: number | string | null
  longitude?: number | string | null
  intencoesCompra: IntencaoCompraResponse[]
}

/**
 * Converte o par latitude/longitude da API em coordenadas utilizáveis no mapa.
 * Retorna `null` se faltar algum dos dois, se forem inválidos ou se vierem como 0,0
 * (valor usado como "sem localização" em outras rotas da API).
 */
function toBuyerPosition(
  latitude: number | string | null | undefined,
  longitude: number | string | null | undefined
): { lat: number; lng: number } | null {
  if (latitude == null || longitude == null) return null
  const lat = Number(latitude)
  const lng = Number(longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (!isLatitudeValid(lat) || !isLongitudeValid(lng)) return null
  if (lat === 0 && lng === 0) return null
  return { lat, lng }
}

/** Banhistas da praia do vendedor com intenção de compra dos produtos que ele vende. */
export async function getBanhistasComIntencao(): Promise<BuyerWithIntentions[]> {
  const { response } = await apiFetch<ApiEnvelope<BanhistaIntencaoResponse[]>>(
    "/intencao-compra/banhistas"
  )
  return (response ?? [])
    .map((body) => {
      const position = toBuyerPosition(body.latitude, body.longitude)
      return {
        id: body.idUsuario,
        name: body.nomeUsuario,
        photoUrl: body.urlFotoPerfil || null,
        lat: position?.lat ?? null,
        lng: position?.lng ?? null,
        intentions: (body.intencoesCompra ?? []).map(mapIntencaoCompra),
      }
    })
    .filter((buyer) => buyer.intentions.length > 0)
}

export async function getMinhasIntencoes(): Promise<PurchaseIntention[]> {
  const { response } = await apiFetch<ApiEnvelope<IntencaoCompraResponse[]>>(
    "/intencao-compra/minhas-intencoes"
  )
  return response.map(mapIntencaoCompra)
}

export interface ConcludePurchaseIntentionPayload {
  idProdutoBase: number
  /** Texto livre de até 200 caracteres (a API só exige que não seja vazio). */
  motivo: string
}

/**
 * Conclui a intenção de compra ativa do usuário para o produto base. A API não apaga o registro:
 * ela marca a intenção como inativa e guarda o motivo e a data da conclusão.
 */
export async function concludePurchaseIntention(payload: ConcludePurchaseIntentionPayload): Promise<void> {
  await apiFetch<ApiEnvelope<unknown>>("/intencao-compra", {
    method: "DELETE",
    body: payload,
  })
}
