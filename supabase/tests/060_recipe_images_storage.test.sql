-- recipe-images bucket: public read, writes only under the caller's own <uid>/ folder.
begin;
select plan(8);

select tests.create_user('aaaaaaaa-0000-0000-0000-0000000000a1', 'img_alice');
select tests.create_user('bbbbbbbb-0000-0000-0000-0000000000b2', 'img_bob');

select ok(
  (select public from storage.buckets where id = 'recipe-images'),
  'recipe-images bucket exists and is public'
);

-- ---- alice writes in her folder ------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}';

select lives_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('recipe-images', 'aaaaaaaa-0000-0000-0000-0000000000a1/11111111-1111-4111-8111-111111111111.jpg',
             'aaaaaaaa-0000-0000-0000-0000000000a1') $$,
  'owner uploads under her own uid folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('recipe-images', 'bbbbbbbb-0000-0000-0000-0000000000b2/x.jpg',
             'aaaaaaaa-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'cannot upload into another user''s folder'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name, owner_id)
     values ('recipe-images', 'loose.jpg', 'aaaaaaaa-0000-0000-0000-0000000000a1') $$,
  '42501', null, 'cannot upload outside a uid folder'
);

-- ---- bob: can read, cannot change alice's photo ---------------------------
set local request.jwt.claims to '{"sub":"bbbbbbbb-0000-0000-0000-0000000000b2","role":"authenticated"}';

select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'recipe-images' and name like 'aaaaaaaa-0000-0000-0000-0000000000a1/%'),
  1,
  'any signed-in user can read recipe photos'
);
select is(
  tests.affected($$ update storage.objects set metadata = '{"x":1}'::jsonb
                    where bucket_id = 'recipe-images' $$),
  0::bigint,
  'another user cannot update the photo'
);

-- ---- anon can read (public bucket) ----------------------------------------
reset role;
set local role anon;
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'recipe-images' and name like 'aaaaaaaa-0000-0000-0000-0000000000a1/%'),
  1,
  'anon can read recipe photos'
);

-- ---- alice can update her own -------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"aaaaaaaa-0000-0000-0000-0000000000a1","role":"authenticated"}';
select is(
  tests.affected($$ update storage.objects set metadata = '{"x":1}'::jsonb
                    where bucket_id = 'recipe-images' $$),
  1::bigint,
  'owner can update her own photo'
);

select * from finish();
rollback;
