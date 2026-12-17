package com.chirag.longtermbreakout.model;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Objects;

/**
 * Columnar weekly series payload reused for stock and index detail documents.
 */
public record WeeklySeries(List<String> columns, List<List<Object>> rows) {

    public WeeklySeries {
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
