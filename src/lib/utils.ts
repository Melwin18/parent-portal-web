export function getInitials(name: string): string {
    return name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0))
        .join('')
        .toUpperCase();
}

export function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0
    }).format(amount);
}

export function formatDate(date: string): string {
    const value = new Date(date);

    if (Number.isNaN(value.getTime())) {
        return 'Not available';
    }

    return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
    }).format(value);
}

export function attendancePercentage(
    present: number,
    absent: number,
    onDuty: number
): number | null {
    const total = present + absent + onDuty;

    if (total === 0) {
        return null;
    }

    return Math.round((present / total) * 1000) / 10;
}

export function outstandingAmount(
    total: number,
    paid: number
): number {
    return Math.max(0, total - paid);
}
// Shared with demo and ERP authentication; preserve the portal's canonical identity.
export function normalizeMobile(input: string): string {
    if (typeof input !== 'string' || input.length > 20) {
        throw new Error('Enter a valid mobile number.');
    }
    let mobile = input.trim().replace(/[\s-]/g, '');
    if (/^[6-9]\d{9}$/.test(mobile)) mobile = `+91${mobile}`;
    if (!/^\+91[6-9]\d{9}$/.test(mobile)) {
        throw new Error('Enter a valid mobile number.');
    }
    return mobile;
}

