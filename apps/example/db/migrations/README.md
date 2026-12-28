# Example migration history

The two initial directories inherit the accepted base history unchanged, including SQL, snapshot identifiers and lineage. This directory is selected by the application manifest, Drizzle context and Wrangler. Future increments belong to Example and must not alter Starter's history.

The library schema declaration still requires central incremental generation, full SQL/snapshot review and fresh/upgrade verification. Copying history does not prepare a database. See [database inputs](../README.md) and [migration rules](../../../../docs/data/migrations.md).
