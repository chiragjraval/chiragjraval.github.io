package com.chirag.longtermbreakout.model;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Columnar quarterly fundamentals payload for stock detail documents.
 */
public record QuarterlySeries(List<String> columns, List<List<Object>> rows) {

    public QuarterlySeries {
        Objects.requireNonNull(columns, "columns");
        columns = List.copyOf(columns);
        Objects.requireNonNull(rows, "rows");
        List<List<Object>> copy = new ArrayList<>(rows.size());
        for (List<Object> row : rows) {
            copy.add(Collections.unmodifiableList(new ArrayList<>(row)));
        }
        rows = Collections.unmodifiableList(copy);
    }
}
