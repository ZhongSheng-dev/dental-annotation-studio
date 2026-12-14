def transform(points, size, orientation):
    """Pixel edges, including the exclusive right and bottom bounds."""
    w, h = size
    result = []
    for x, y in points:
        if not (0 <= x <= w and 0 <= y <= h):
            raise ValueError("Point outside image")
        result.append({2: (w-x, y), 3: (w-x, h-y), 4: (x, h-y), 5: (y, x),
                       6: (h-y, x), 7: (h-y, w-x), 8: (y, w-x)}.get(orientation, (x, y)))
    return result
