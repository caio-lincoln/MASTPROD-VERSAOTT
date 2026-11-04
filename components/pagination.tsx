"use client"

import { Button } from "@/components/ui/button"
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react"

interface PaginationProps {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  itemsPerPage: number
  totalItems: number
}

export function Pagination({ currentPage, totalPages, onPageChange, itemsPerPage, totalItems }: PaginationProps) {
  // Ensure all inputs are valid numbers to prevent NaN errors
  const safeCurrentPage = typeof currentPage !== "number" || Number.isNaN(currentPage) || currentPage < 1 ? 1 : currentPage
  const safeItemsPerPage = typeof itemsPerPage !== "number" || Number.isNaN(itemsPerPage) || itemsPerPage < 1 ? 10 : itemsPerPage
  const safeTotalItems = typeof totalItems !== "number" || Number.isNaN(totalItems) ? 0 : totalItems
  const safeTotalPages = typeof totalPages !== "number" || Number.isNaN(totalPages) || totalPages < 0 ? 0 : totalPages

  const startItem = (safeCurrentPage - 1) * safeItemsPerPage + 1
  const endItem = Math.min(safeCurrentPage * safeItemsPerPage, safeTotalItems)

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-1 py-1">
      <div className="text-sm text-muted-foreground tabular-nums">
        Mostrando <span className="font-medium text-foreground">{startItem}</span> a{" "}
        <span className="font-medium text-foreground">{endItem}</span> de{" "}
        <span className="font-medium text-foreground">{safeTotalItems}</span> resultados
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(1)}
          disabled={safeCurrentPage === 1}
          aria-label="Primeira página"
          className="hidden sm:inline-flex bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          <ChevronsLeft className="w-4 h-4" />
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(safeCurrentPage - 1)}
          disabled={safeCurrentPage === 1}
          aria-label="Página anterior"
          className="bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          <ChevronLeft className="w-4 h-4" />
        </Button>

        <span className="sm:hidden px-2 text-sm text-muted-foreground tabular-nums">
          {safeCurrentPage} / {safeTotalPages || 1}
        </span>
        <div className="hidden sm:flex items-center gap-1">
          {Array.from({ length: Math.min(5, safeTotalPages || 0) }, (_, i) => {
            let pageNum: number
            if (safeTotalPages <= 5) {
              pageNum = i + 1
            } else if (safeCurrentPage <= 3) {
              pageNum = i + 1
            } else if (safeCurrentPage >= safeTotalPages - 2) {
              pageNum = safeTotalPages - 4 + i
            } else {
              pageNum = safeCurrentPage - 2 + i
            }

            return (
              <Button
                key={pageNum}
                variant={safeCurrentPage === pageNum ? "default" : "outline"}
                size="sm"
                onClick={() => onPageChange(pageNum)}
                className={
                  safeCurrentPage === pageNum
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                }
              >
                {pageNum}
              </Button>
            )
          })}
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(safeCurrentPage + 1)}
          disabled={safeCurrentPage >= safeTotalPages}
          aria-label="Próxima página"
          className="bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          <ChevronRight className="w-4 h-4" />
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(safeTotalPages)}
          disabled={safeCurrentPage === safeTotalPages}
          aria-label="Última página"
          className="hidden sm:inline-flex bg-card border-border text-muted-foreground hover:bg-accent hover:text-accent-foreground disabled:opacity-50"
        >
          <ChevronsRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  )
}
