package billing

import (
	"os"
	"strconv"
)

// MaxTelegramAccounts returns how many TG accounts a user may register (DECISIONS.md).
// DEV_MAX_TG_ACCOUNTS in env overrides tier limits for local multi-account testing.
func MaxTelegramAccounts(plan string) int {
	if override := os.Getenv("DEV_MAX_TG_ACCOUNTS"); override != "" {
		if n, err := strconv.Atoi(override); err == nil && n > 0 {
			return n
		}
	}
	switch plan {
	case "pro":
		return 5
	case "team":
		return 20
	default:
		return 1
	}
}
