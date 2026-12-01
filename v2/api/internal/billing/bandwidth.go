package billing

import (
	"context"
	"fmt"

	"github.com/google/uuid"
)

// BandwidthAllowed returns false if monthly upload+download would exceed plan cap.
func (s *Service) BandwidthAllowed(ctx context.Context, userID uuid.UUID, additionalBytes int64) (bool, *UsageOverage, error) {
	summary, err := s.users.GetUsageSummary(ctx, userID)
	if err != nil {
		return false, nil, err
	}
	// 0 = unlimited (no monthly cap)
	if summary.MaxBandwidthGBMonth <= 0 {
		return true, nil, nil
	}
	maxBytes := int64(summary.MaxBandwidthGBMonth) * 1024 * 1024 * 1024
	used := summary.BytesUploadedMonth + summary.BytesDownloadedMonth
	if used+additionalBytes > maxBytes {
		return false, &UsageOverage{
			UsedBytes:  used,
			MaxBytes:   maxBytes,
			Plan:       summary.Plan,
			UsageMonth: summary.UsageMonth,
		}, nil
	}
	return true, nil, nil
}

type UsageOverage struct {
	UsedBytes  int64  `json:"used_bytes"`
	MaxBytes   int64  `json:"max_bytes"`
	Plan       string `json:"plan"`
	UsageMonth string `json:"usage_month"`
}

func (o *UsageOverage) Error() string {
	return fmt.Sprintf("monthly bandwidth limit reached (%s plan)", o.Plan)
}
