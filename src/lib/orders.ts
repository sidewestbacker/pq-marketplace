export type OrderRow = {
  id: string;
  listing_id: string;
  buyer_id: string;
  seller_id: string;
  price_sats: number;
  status: string;
  payment_method: string | null;
  payment_proof: string | null;
  payment_confirmed_at: string | null;
  expires_at: string | null;
  created_at: string;
  title_pl: string;
  title_en: string;
  photo_url: string | null;
  buyer_name: string;
  seller_name: string;
  seller_username: string | null;
  buyer_username: string | null;
  review_rating: number | null;
};

export function mapOrder(row: OrderRow, viewerId: string) {
  return {
    id: row.id,
    listingId: row.listing_id,
    priceSats: Number(row.price_sats),
    status: row.status,
    paymentMethod: row.payment_method,
    paymentProof:
      row.payment_method === "cashu"
        ? null
        : row.buyer_id === viewerId || row.seller_id === viewerId
          ? row.payment_proof
          : null,
    paymentConfirmed: Boolean(row.payment_confirmed_at) || row.status === "funded_locked" || row.status === "delivered" || row.status === "released",
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    role: row.buyer_id === viewerId ? "buyer" : "seller",
    listing: {
      titlePl: row.title_pl,
      titleEn: row.title_en,
      photoUrl: row.photo_url,
    },
    buyer: { id: row.buyer_id, name: row.buyer_name, username: row.buyer_username },
    seller: { id: row.seller_id, name: row.seller_name, username: row.seller_username },
    reviewRating: row.review_rating,
  };
}

export const ORDER_SELECT = `
  select o.*, l.title_pl, l.title_en, l.photo_url,
    b.display_name as buyer_name, b.username as buyer_username,
    s.display_name as seller_name, s.username as seller_username,
    r.rating as review_rating
  from orders o
  join listings l on l.id = o.listing_id
  join users b on b.id = o.buyer_id
  join users s on s.id = o.seller_id
  left join reviews r on r.order_id = o.id
`;
