import numpy as np


def drivers(values, columns, pass_index):
    """Select one class, then aggregate one-hot contributions by field."""
    if isinstance(values, list):
        row = np.asarray(values[pass_index])[0]
    else:
        array = np.asarray(values)
        row = array[0, :, pass_index] if array.ndim == 3 else array[0]
    if row.shape != (len(columns),) or not np.isfinite(row).all():
        raise ValueError("Unexpected SHAP output")
    totals = {}
    for name, value in zip(columns, row):
        field = next((key for key in ("region", "gender", "highest_education", "age_band")
                      if name.startswith(key + "_")), name)
        totals[field] = totals.get(field, 0.0) + float(value)
    return totals
