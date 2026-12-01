import math
from typing import List, Dict, Set, Optional, Tuple
from .models import RetrievedContextItem, ContextBudgetReport, ContextItemRelevance

CHARS_PER_TOKEN = 4

class ContextBudgetManager:

    def __init__(
        self,
        max_tokens: int = 8000,
        max_files: int = 10,
        max_lines_per_file: int = 200
    ):
        self.max_tokens = max_tokens
        self.max_files = max_files
        self.max_lines_per_file = max_lines_per_file

    @classmethod
    def estimate_tokens(cls, text: Optional[str]) -> int:
        if not text:
            return 0
        return max(1, math.ceil(len(text) / CHARS_PER_TOKEN))

    def assemble_context(
        self,
        candidate_items: List[RetrievedContextItem]
    ) -> Tuple[List[RetrievedContextItem], ContextBudgetReport]:
        """
        Takes candidate context items sorted by relevance score, enforces budget limits,
        applies boundary-preserving truncation, and produces a budget report.
        """
        # Sort candidates strictly by score descending
        sorted_candidates = sorted(candidate_items, key=lambda x: x.score, reverse=True)

        final_items: List[RetrievedContextItem] = []
        omitted_files: List[str] = []
        seen_files: Set[str] = set()

        total_tokens = 0
        truncated = False
        excerpts_by_type: Dict[str, int] = {
            "COMPLETE_SOURCE": 0,
            "PARTIAL_SOURCE": 0,
            "METADATA_ONLY": 0
        }

        for item in sorted_candidates:
            if item.file_path in seen_files:
                continue

            if len(final_items) >= self.max_files:
                omitted_files.append(item.file_path)
                truncated = True
                continue

            content = item.content or ""
            content_lines = content.splitlines()

            # 1. Check if complete source fits in remaining token budget
            raw_tokens = self.estimate_tokens(content)

            if len(content_lines) <= self.max_lines_per_file and (total_tokens + raw_tokens) <= self.max_tokens:
                # Include as COMPLETE_SOURCE
                item.excerpt_type = "COMPLETE_SOURCE"
                item.estimated_tokens = raw_tokens
                total_tokens += raw_tokens
                excerpts_by_type["COMPLETE_SOURCE"] += 1
                final_items.append(item)
                seen_files.add(item.file_path)

            elif len(content_lines) > self.max_lines_per_file:
                # Need to trim lines while preserving code boundaries
                trimmed_content, start_l, end_l = self._trim_preserving_boundaries(
                    content_lines,
                    item.start_line or 1,
                    item.end_line or len(content_lines)
                )
                trimmed_tokens = self.estimate_tokens(trimmed_content)

                if (total_tokens + trimmed_tokens) <= self.max_tokens:
                    item.content = trimmed_content
                    item.excerpt_type = "PARTIAL_SOURCE"
                    item.start_line = start_l
                    item.end_line = end_l
                    item.estimated_tokens = trimmed_tokens
                    total_tokens += trimmed_tokens
                    excerpts_by_type["PARTIAL_SOURCE"] += 1
                    final_items.append(item)
                    seen_files.add(item.file_path)
                    truncated = True
                else:
                    # Token budget exceeded for source: degrade to METADATA_ONLY
                    item.content = f"[Source omitted due to token budget limit ({raw_tokens} tokens). Symbols: {', '.join(item.symbols_present[:5])}]"
                    item.excerpt_type = "METADATA_ONLY"
                    meta_tokens = self.estimate_tokens(item.content)
                    item.estimated_tokens = meta_tokens
                    total_tokens += meta_tokens
                    excerpts_by_type["METADATA_ONLY"] += 1
                    final_items.append(item)
                    seen_files.add(item.file_path)
                    truncated = True

            elif (total_tokens + raw_tokens) > self.max_tokens:
                # Degrade to METADATA_ONLY if even metadata fits
                meta_content = f"[Source omitted due to token budget limit ({raw_tokens} tokens). Symbols: {', '.join(item.symbols_present[:5])}]"
                meta_tokens = self.estimate_tokens(meta_content)
                if (total_tokens + meta_tokens) <= self.max_tokens:
                    item.content = meta_content
                    item.excerpt_type = "METADATA_ONLY"
                    item.estimated_tokens = meta_tokens
                    total_tokens += meta_tokens
                    excerpts_by_type["METADATA_ONLY"] += 1
                    final_items.append(item)
                    seen_files.add(item.file_path)
                    truncated = True
                else:
                    omitted_files.append(item.file_path)
                    truncated = True

        report = ContextBudgetReport(
            total_estimated_tokens=total_tokens,
            token_budget_limit=self.max_tokens,
            token_estimation_method="heuristic_4_chars_per_token",
            truncated=truncated,
            files_included=len(final_items),
            files_omitted=len(omitted_files),
            omitted_files=omitted_files,
            excerpts_by_type=excerpts_by_type
        )

        return final_items, report

    def _trim_preserving_boundaries(
        self,
        lines: List[str],
        target_start: int,
        target_end: int
    ) -> Tuple[str, int, int]:
        total = len(lines)
        if total <= self.max_lines_per_file:
            return "\n".join(lines), 1, total

        # Center the window around target_start .. target_end
        target_mid = (target_start + target_end) // 2
        half_window = self.max_lines_per_file // 2

        start_idx = max(0, target_mid - half_window - 1)
        end_idx = min(total, start_idx + self.max_lines_per_file)

        # Adjust start if end hits the boundary
        if end_idx == total:
            start_idx = max(0, total - self.max_lines_per_file)

        window_lines = lines[start_idx:end_idx]
        header = f"// [--- Lines 1 to {start_idx} omitted for budget ---]\n" if start_idx > 0 else ""
        footer = f"\n// [--- Lines {end_idx + 1} to {total} omitted for budget ---]" if end_idx < total else ""

        return header + "\n".join(window_lines) + footer, start_idx + 1, end_idx
