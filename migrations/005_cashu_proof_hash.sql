update orders
set payment_proof = null
where payment_method = 'cashu'
  and payment_proof like 'cashu%';
