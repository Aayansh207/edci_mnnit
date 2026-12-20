import { useState } from "react";

// Sorting changes which records belong to each page, just like filtering does.
export function useTablePage() {
  const [pageNumber, setPageNumber] = useState(1);
  const [sort, setSort] = useState();
  function changeSort(next) {
    setPageNumber(1);
    setSort(next);
  }
  return { pageNumber, setPageNumber, sort, changeSort };
}
