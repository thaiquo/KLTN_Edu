ALTER TABLE class_rooms
    ADD COLUMN province_code VARCHAR(50),
    ADD COLUMN commune_code VARCHAR(50);

ALTER TABLE class_rooms
    ADD CONSTRAINT ck_class_room_location_codes
    CHECK (commune_code IS NULL OR province_code IS NOT NULL);
