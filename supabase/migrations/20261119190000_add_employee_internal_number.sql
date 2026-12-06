-- MeliNotepad: identificador numérico sequencial para cadastros de pessoas.
-- O UUID permanece como chave técnica e employee_code permanece como código operacional.

alter table public.employees
  add column internal_number integer generated always as identity;

alter table public.employees
  add constraint employees_internal_number_positive
    check (internal_number > 0),
  add constraint employees_internal_number_unique
    unique (internal_number);

comment on column public.employees.internal_number is
  'Identificador interno numérico, gerado automaticamente e nunca reutilizado. Exibição sugerida com quatro dígitos (0001, 0002...).';
