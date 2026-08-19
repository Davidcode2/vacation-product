ALTER TABLE trip_projects DROP CONSTRAINT trip_projects_slug_key;
ALTER TABLE trip_projects ADD CONSTRAINT trip_projects_owner_slug_key UNIQUE (owner_subject, slug);
