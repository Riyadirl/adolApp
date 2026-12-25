import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, RefreshControl } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { BASE_URL } from '../scr/config';

// Reviews = real product reviews from the backend (written on Product Details).
const ReviewsScreen = () => {
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState(null);
    const load = useCallback(async () => {
        try {
            setError(null);
            const token = await AsyncStorage.getItem('access_token');
            const res = await fetch(`${BASE_URL}/api/reviews/`, { headers: { Authorization: `Bearer ${token}` } });
            const data = await res.json();
            if (res.ok && data.success) setReviews(data.data.reviews || []);
            else setError(data.message || 'Could not load reviews.');
        } catch (e) { setError('Network error: could not reach the server.'); }
        finally { setLoading(false); setRefreshing(false); }
    }, []);
    useFocusEffect(useCallback(() => { load(); }, [load]));
    if (loading) return (<View style={styles.centered}><ActivityIndicator size="large" color="#059BDE" /><Text style={styles.muted}>Loading reviews...</Text></View>);
    return (
        <View style={styles.container}>
            <Text style={styles.header}>Product Reviews</Text>
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <FlatList data={reviews} keyExtractor={(item) => String(item.id)}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
                ListEmptyComponent={<Text style={styles.muted}>No reviews yet. Open a product in the Store and write the first one.</Text>}
                renderItem={({ item }) => (
                    <View style={styles.card}>
                        <Text style={styles.product}>{item.product_title}</Text>
                        <View style={styles.stars}>
                            {[1,2,3,4,5].map((i) => (<Icon key={i} name={i <= item.rating ? 'star' : 'star-outline'} size={16} color="#FFD700" />))}
                            <Text style={styles.user}>  {item.user}</Text>
                        </View>
                        <Text style={styles.comment}>{item.comment}</Text>
                        <Text style={styles.date}>{new Date(item.created_at).toLocaleDateString()}</Text>
                    </View>
                )} />
        </View>
    );
};
const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#E8F9FF', padding: 16 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#E8F9FF' },
    header: { fontSize: 24, fontWeight: '700', color: '#333', marginBottom: 14 },
    card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10 },
    product: { fontSize: 16, fontWeight: '700', color: '#0277BD' },
    stars: { flexDirection: 'row', alignItems: 'center', marginVertical: 5 },
    user: { fontSize: 13, fontWeight: '600', color: '#555' },
    comment: { fontSize: 14, color: '#333', lineHeight: 20 },
    date: { fontSize: 12, color: '#888', marginTop: 5 },
    muted: { color: '#777', textAlign: 'center', marginTop: 16 },
    error: { color: 'red', marginBottom: 10 },
});
export default ReviewsScreen;
