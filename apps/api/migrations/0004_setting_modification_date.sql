-- A setting is dated by the database at each change (RG-25: when the crown ceiling changed).
-- Prisma Client set parametre.date_modification on every update (@updatedAt); without it, a raw
-- UPDATE would keep the previous date.
CREATE FUNCTION "set_setting_modification_date"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW."date_modification" := CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;
CREATE TRIGGER "setting_dated_now" BEFORE UPDATE ON "parametre"
    FOR EACH ROW EXECUTE FUNCTION "set_setting_modification_date"();
