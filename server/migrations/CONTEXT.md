# server/migrations: database changes

One pair of files per change, applied in order when the server starts:

- `NNNN_what-it-does.up.sql` makes the change
- `NNNN_what-it-does.down.sql` undoes it

The server refuses a change with no way back. Never edit a change that has
reached `main`; add a new one.
