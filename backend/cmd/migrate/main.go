// migrate applies a plain SQL file (schema DDL, idempotent CREATE TABLE IF
// NOT EXISTS / ON CONFLICT statements) against DATABASE_URL. It exists
// because RDS has no docker-entrypoint-initdb.d hook the way a local
// docker-compose Postgres does, so deploy/init/postgres/01-seed.sql has to be
// applied by hand once against a fresh RDS instance.
package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

func main() {
	if len(os.Args) != 2 {
		fmt.Fprintln(os.Stderr, "usage: migrate <sql-file>")
		os.Exit(1)
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		fmt.Fprintln(os.Stderr, "DATABASE_URL is required")
		os.Exit(1)
	}
	raw, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Fprintf(os.Stderr, "read %s: %v\n", os.Args[1], err)
		os.Exit(1)
	}
	db, err := sql.Open("pgx", url)
	if err != nil {
		fmt.Fprintf(os.Stderr, "open database: %v\n", err)
		os.Exit(1)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	if _, err := db.ExecContext(ctx, string(raw)); err != nil {
		fmt.Fprintf(os.Stderr, "exec %s: %v\n", os.Args[1], err)
		os.Exit(1)
	}
	fmt.Printf("applied %s\n", os.Args[1])
}
