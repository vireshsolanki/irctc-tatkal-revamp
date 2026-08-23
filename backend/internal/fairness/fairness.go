package fairness

type Demand struct {
	ID   string `json:"id"`
	Mask uint64 `json:"mask"`
	Want int    `json:"want"`
}

type Allocation struct {
	ID        string `json:"id"`
	Allocated int    `json:"allocated"`
}

func ProgressiveFill(legs int, berthCount int, demands []Demand) []Allocation {
	remaining := make([]int, legs)
	for i := range remaining {
		remaining[i] = berthCount
	}

	alloc := make([]Allocation, len(demands))
	for i, demand := range demands {
		alloc[i] = Allocation{ID: demand.ID}
	}

	for {
		pick := -1
		for i, demand := range demands {
			if alloc[i].Allocated >= demand.Want {
				continue
			}
			if !fits(remaining, demand.Mask) {
				continue
			}
			if pick == -1 || alloc[i].Allocated < alloc[pick].Allocated {
				pick = i
			}
		}
		if pick == -1 {
			break
		}

		alloc[pick].Allocated++
		consume(remaining, demands[pick].Mask)
	}

	return alloc
}

func JainIndex(values []int) float64 {
	if len(values) == 0 {
		return 0
	}
	sum := 0.0
	sumSquares := 0.0
	for _, value := range values {
		v := float64(value)
		sum += v
		sumSquares += v * v
	}
	if sumSquares == 0 {
		return 0
	}
	n := float64(len(values))
	return (sum * sum) / (n * sumSquares)
}

func fits(remaining []int, mask uint64) bool {
	for leg := 0; leg < len(remaining); leg++ {
		if mask&(uint64(1)<<leg) == 0 {
			continue
		}
		if remaining[leg] == 0 {
			return false
		}
	}
	return true
}

func consume(remaining []int, mask uint64) {
	for leg := 0; leg < len(remaining); leg++ {
		if mask&(uint64(1)<<leg) != 0 {
			remaining[leg]--
		}
	}
}
