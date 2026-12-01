export function shouldMarkRequirementFilled(status, headcount, shortlistedCount) {
  const requiredPositions = Number(headcount)
  const shortlistedPositions = Number(shortlistedCount)

  return status === 'OPEN'
    && Number.isSafeInteger(requiredPositions)
    && requiredPositions > 0
    && Number.isSafeInteger(shortlistedPositions)
    && shortlistedPositions >= requiredPositions
}
