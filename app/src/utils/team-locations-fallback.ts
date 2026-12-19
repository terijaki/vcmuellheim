type LocationsResult<T> = {
  items: T[];
};

/**
 * Load venue data for team JSON-LD without failing the public page when the lookup errors.
 */
export async function loadTeamLocationsOrEmpty<T>(
  load: () => Promise<LocationsResult<T>>,
): Promise<LocationsResult<T>> {
  try {
    return await load();
  } catch (error) {
    console.error("teams/$slug: failed to load locations for JSON-LD", error);
    return { items: [] };
  }
}
