package queue

import "math/rand"

type Position struct {
	ID       string `json:"id"`
	Position int    `json:"position"`
}

// Assign randomises queue position with a seeded Fisher-Yates shuffle so tests
// and demos can replay the same ordering exactly.
func Assign(ids []string, seed int64) []Position {
	working := append([]string(nil), ids...)
	rng := rand.New(rand.NewSource(seed))

	for i := len(working) - 1; i > 0; i-- {
		j := rng.Intn(i + 1)
		working[i], working[j] = working[j], working[i]
	}

	positions := make([]Position, len(working))
	for i, id := range working {
		positions[i] = Position{ID: id, Position: i + 1}
	}
	return positions
}
