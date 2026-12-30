// Standalone zero-dependency Go Merkle-DAG verifier for Sovereign Cell logs.
// Matches src/kernel/identity.ts canonicalJson, computePayloadDigest, and computeEventHash byte-for-byte.
//
// Usage:
//
//	go run ./tools/verify-log path/to/export-bundle.json
//	cat export-bundle.json | go run ./tools/verify-log -
package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"sort"
	"strings"
)

const genesisHash = "GENESIS"

type StoredEvent struct {
	Seq             int                    `json:"seq"`
	ID              string                 `json:"id"`
	CellID          string                 `json:"cellId"`
	IntentID        string                 `json:"intentId"`
	AppID           string                 `json:"appId"`
	SchemaVersion   *int                   `json:"schemaVersion,omitempty"`
	EffectiveDate   string                 `json:"effectiveDate"`
	CreatedAt       string                 `json:"createdAt"`
	ActorID         string                 `json:"actorId"`
	ActorAlias      string                 `json:"actorAlias"`
	ActorPubKey     string                 `json:"actorPubKey,omitempty"`
	ActorSig        string                 `json:"actorSig,omitempty"`
	SignedPayload   map[string]any         `json:"signedPayload,omitempty"`
	IdempotencyKey  string                 `json:"idempotencyKey,omitempty"`
	Causality       map[string]any         `json:"causality,omitempty"`
	Encryption      map[string]any         `json:"encryption,omitempty"`
	PayloadDigest   string                 `json:"payloadDigest"`
	PayloadDetached bool                   `json:"payloadDetached,omitempty"`
	Payload         map[string]any         `json:"payload"`
	Parents         []string               `json:"parents,omitempty"`
	PrevHash        string                 `json:"prevHash"`
	Hash            string                 `json:"hash"`
}

type ExportBundle struct {
	CellID string        `json:"cellId"`
	Events []StoredEvent `json:"events"`
}

func jsonStringNoEscape(s string) (string, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(s); err != nil {
		return "", err
	}
	return strings.TrimSuffix(buf.String(), "\n"), nil
}

func canonicalJSON(v any) (string, error) {
	switch val := v.(type) {
	case nil:
		return "null", nil
	case bool:
		if val {
			return "true", nil
		}
		return "false", nil
	case json.Number:
		return val.String(), nil
	case float64, int, int64:
		b, err := json.Marshal(val)
		return string(b), err
	case string:
		return jsonStringNoEscape(val)
	case []any:
		parts := make([]string, len(val))
		for i, item := range val {
			s, err := canonicalJSON(item)
			if err != nil {
				return "", err
			}
			parts[i] = s
		}
		return "[" + strings.Join(parts, ",") + "]", nil
	case []string:
		parts := make([]string, len(val))
		for i, item := range val {
			s, err := jsonStringNoEscape(item)
			if err != nil {
				return "", err
			}
			parts[i] = s
		}
		return "[" + strings.Join(parts, ",") + "]", nil
	case map[string]any:
		keys := make([]string, 0, len(val))
		for k := range val {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		parts := make([]string, 0, len(keys))
		for _, k := range keys {
			ks, err := jsonStringNoEscape(k)
			if err != nil {
				return "", err
			}
			vs, err := canonicalJSON(val[k])
			if err != nil {
				return "", err
			}
			parts = append(parts, ks+":"+vs)
		}
		return "{" + strings.Join(parts, ",") + "}", nil
	default:
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		enc.SetEscapeHTML(false)
		if err := enc.Encode(val); err != nil {
			return "", err
		}
		return strings.TrimSuffix(buf.String(), "\n"), nil
	}
}

func sha256Hex(s string) string {
	sum := sha256.Sum256([]byte(s))
	return hex.EncodeToString(sum[:])
}

func verifyEvents(events []StoredEvent) (int, string, error) {
	prevHash := genesisHash
	seen := map[string]bool{genesisHash: true}

	for _, ev := range events {
		parents := ev.Parents
		if len(parents) == 0 {
			parents = []string{ev.PrevHash}
		}
		if ev.PrevHash != prevHash || parents[0] != prevHash {
			return 0, "", fmt.Errorf("seq %d: prevHash/parent[0] mismatch (expected %s, got prevHash=%s parent0=%s)", ev.Seq, prevHash, ev.PrevHash, parents[0])
		}
		for _, p := range parents {
			if !seen[p] {
				return 0, "", fmt.Errorf("seq %d: unknown DAG parent hash %q", ev.Seq, p)
			}
		}

		if !ev.PayloadDetached {
			payload := ev.Payload
			if payload == nil {
				payload = map[string]any{}
			}
			cp, err := canonicalJSON(payload)
			if err != nil {
				return 0, "", fmt.Errorf("seq %d: canonical payload error: %w", ev.Seq, err)
			}
			actualDigest := sha256Hex(cp)
			if ev.PayloadDigest != "" && actualDigest != ev.PayloadDigest {
				return 0, "", fmt.Errorf("seq %d: payloadDigest mismatch (expected %s, got %s)", ev.Seq, ev.PayloadDigest, actualDigest)
			}
		}

		schemaVersion := 1
		if ev.SchemaVersion != nil {
			schemaVersion = *ev.SchemaVersion
		}
		body := map[string]any{
			"id":            ev.ID,
			"cellId":        ev.CellID,
			"intentId":      ev.IntentID,
			"appId":         ev.AppID,
			"schemaVersion": schemaVersion,
			"effectiveDate": ev.EffectiveDate,
			"createdAt":     ev.CreatedAt,
			"actorId":       ev.ActorID,
			"actorAlias":    ev.ActorAlias,
			"payloadDigest": ev.PayloadDigest,
		}
		if ev.ActorPubKey != "" {
			body["actorPubKey"] = ev.ActorPubKey
		}
		if ev.ActorSig != "" {
			body["actorSig"] = ev.ActorSig
		}
		if ev.SignedPayload != nil {
			body["signedPayload"] = ev.SignedPayload
		}
		if ev.IdempotencyKey != "" {
			body["idempotencyKey"] = ev.IdempotencyKey
		}
		if ev.Causality != nil {
			body["causality"] = ev.Causality
		}
		if ev.Encryption != nil {
			body["encryption"] = ev.Encryption
		}

		parentsJSON, err := canonicalJSON(parents)
		if err != nil {
			return 0, "", fmt.Errorf("seq %d: canonical parents error: %w", ev.Seq, err)
		}
		bodyJSON, err := canonicalJSON(body)
		if err != nil {
			return 0, "", fmt.Errorf("seq %d: canonical body error: %w", ev.Seq, err)
		}
		expectedHash := sha256Hex(parentsJSON + "\n" + bodyJSON)
		if expectedHash != ev.Hash {
			return 0, "", fmt.Errorf("seq %d: Merkle-DAG hash mismatch (expected %s, got %s)", ev.Seq, ev.Hash, expectedHash)
		}

		seen[ev.Hash] = true
		prevHash = ev.Hash
	}

	return len(events), prevHash, nil
}

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "usage: verify-log <bundle.json | ->")
		os.Exit(2)
	}
	var raw []byte
	var err error
	if os.Args[1] == "-" {
		raw, err = io.ReadAll(os.Stdin)
	} else {
		raw, err = os.ReadFile(os.Args[1])
	}
	if err != nil {
		fmt.Fprintf(os.Stderr, "read error: %v\n", err)
		os.Exit(2)
	}

	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var bundle ExportBundle
	if err := dec.Decode(&bundle); err != nil {
		fmt.Fprintf(os.Stderr, "json decode error: %v\n", err)
		os.Exit(2)
	}

	count, head, err := verifyEvents(bundle.Events)
	if err != nil {
		fmt.Printf(`{"ok":false,"error":%q}`+"\n", err.Error())
		os.Exit(1)
	}
	fmt.Printf(`{"ok":true,"cellId":%q,"checked":%d,"headHash":%q}`+"\n", bundle.CellID, count, head)
}
