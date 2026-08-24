package booking

import (
	"go/parser"
	"go/token"
	"path/filepath"
	"strings"
	"testing"
)

func TestHotPathDoesNotImportAccountPlane(t *testing.T) {
	t.Parallel()

	blocked := map[string]struct{}{
		"tatkal/internal/accounts": {},
		"tatkal/internal/otp":      {},
	}
	packages := []string{
		filepath.Join("..", "booking"),
		filepath.Join("..", "alloc"),
	}

	for _, dir := range packages {
		matches, err := filepath.Glob(filepath.Join(dir, "*.go"))
		if err != nil {
			t.Fatalf("Glob(%q) error = %v", dir, err)
		}
		for _, file := range matches {
			if strings.HasSuffix(file, "_test.go") {
				continue
			}
			parsed, err := parser.ParseFile(token.NewFileSet(), file, nil, parser.ImportsOnly)
			if err != nil {
				t.Fatalf("ParseFile(%q) error = %v", file, err)
			}
			for _, spec := range parsed.Imports {
				path := strings.Trim(spec.Path.Value, `"`)
				if _, ok := blocked[path]; ok {
					t.Fatalf("%s imports blocked account-plane package %s", file, path)
				}
			}
		}
	}
}
