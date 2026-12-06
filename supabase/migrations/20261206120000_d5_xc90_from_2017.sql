-- Owner, 06/12/2026: the XC90 D5 came to Brazil in model year 2017 (built in
-- 2016), not 2018. src/lib/taxonomy/data.ts and the generated taxonomy data
-- migration already say so; this brings databases that applied the older
-- taxonomy data to the same value. Idempotent.
update public.vehicle_engines
set brazil_offers = '[{"modelIds":["xc60"],"yearStart":2015,"yearEnd":2020},{"modelIds":["xc90"],"yearStart":2017,"yearEnd":2020}]'::jsonb
where id = 'd5';
