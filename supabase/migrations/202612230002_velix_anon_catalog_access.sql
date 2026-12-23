-- Anonymous visitors need to evaluate the published-training policy used by the
-- public catalog. That policy calls public.is_velix_admin(), which returns false
-- without an authenticated session but still requires execute permission.
grant execute on function public.is_velix_admin() to anon;
