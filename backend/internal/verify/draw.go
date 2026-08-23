package verify

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"sort"

	"tatkal/internal/queue"
)

type Commitment struct {
	Hash       string   `json:"hash"`
	Applicants []string `json:"applicants"`
}

type Verification struct {
	Commitment Commitment       `json:"commitment"`
	Seed       int64            `json:"seed"`
	Positions  []queue.Position `json:"positions"`
}

func Commit(applicants []string) Commitment {
	canonical := append([]string(nil), applicants...)
	sort.Strings(canonical)

	sum := sha256.Sum256([]byte(fmt.Sprintf("%q", canonical)))
	return Commitment{
		Hash:       hex.EncodeToString(sum[:]),
		Applicants: canonical,
	}
}

func Draw(applicants []string, seed int64) Verification {
	commitment := Commit(applicants)
	return Verification{
		Commitment: commitment,
		Seed:       seed,
		Positions:  queue.Assign(commitment.Applicants, seed),
	}
}

func Verify(applicants []string, seed int64, expectedHash string) (Verification, bool) {
	verification := Draw(applicants, seed)
	return verification, verification.Commitment.Hash == expectedHash
}
